<?php
namespace App\Services;

use PDO;
use PHPMailer\PHPMailer\PHPMailer;
use Psr\Http\Message\ServerRequestInterface as Request;

class PasswordResetService
{
  private PDO $db;
  private array $config;
  private AuditLogger $audit;

  public function __construct(\PDO $db, array $config, ?AuditLogger $audit = null)
  {
    // <-- erwartet 2 Parameter (AuditLogger optional, S-08)
    $this->db = $db;
    $this->config = $config;
    $this->audit = $audit ?? new AuditLogger($db);
  }

  public function sendResetEmail(string $email, string $loginname): array
  {
    // 1. Loginname in authentication suchen
    $stmt = $this->db->prepare("
    SELECT a.id AS loginid, u.email 
    FROM authentification a
    JOIN users u ON u.loginid = a.id
    WHERE a.loginname = :loginname
      AND u.email = :email
");
    $stmt->execute([
      ':loginname' => $loginname,
      ':email' => $email,
    ]);

    $row = $stmt->fetch(\PDO::FETCH_ASSOC);

    if (!$row) {
      return ['success' => false, 'error' => 'backend.error.notFound.userNotFound'];
    }

    // 2. Token generieren
    $token = bin2hex(random_bytes(32));
    $expires = time() + 3600;

    $insert = $this->db->prepare("
        INSERT INTO password_reset_tokens (user_id, token, expires_at_timestamp)
        VALUES (:user_id, :token, :expires)
    ");
    $insert->execute([
      ':user_id' => $row['loginid'],
      ':token' => $token,
      ':expires' => $expires,
    ]);

    // 3. Email-Versand kannst du hier einbauen
    $mailer = new \App\Services\MailerService();
    $mailer->sendPasswordResetEmail($email, $token);
    return ['success' => true];
  }

  /**
   * Prüft, ob ein Token gültig ist: vorhanden, nicht abgelaufen, noch nicht verwendet.
   */
  public function validateToken(string $token): bool
  {
    $stmt = $this->db->prepare(
      'SELECT id FROM password_reset_tokens
        WHERE token = :token
          AND expires_at_timestamp > :now
          AND is_used = FALSE
        LIMIT 1',
    );
    $stmt->execute(['token' => $token, 'now' => time()]);

    return (bool) $stmt->fetch(PDO::FETCH_ASSOC);
  }

  public function resetPassword(string $token, string $newPassword, ?Request $request = null): array
  {
    // Token validieren (password_reset_tokens, wie in sendResetEmail geschrieben)
    $stmt = $this->db->prepare(
      'SELECT a.id AS loginid, a.loginname
         FROM password_reset_tokens t
         JOIN authentification a ON a.id = t.user_id
        WHERE t.token = :token
          AND t.expires_at_timestamp > :now
          AND t.is_used = FALSE
        LIMIT 1',
    );
    $stmt->execute(['token' => $token, 'now' => time()]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$row) {
      return ['success' => false, 'error' => 'backend.error.token.invalid'];
    }

    $hash = password_hash($newPassword, PASSWORD_DEFAULT);
    $sql2 = 'UPDATE authentification SET password = :pw WHERE loginname = :loginname';
    $stmt2 = $this->db->prepare($sql2);
    $stmt2->execute([
      'pw' => $hash,
      'loginname' => $row['loginname'],
    ]);

    // Token single-use: als verwendet markieren
    $stmt3 = $this->db->prepare(
      'UPDATE password_reset_tokens SET is_used = TRUE WHERE token = :token',
    );
    $stmt3->execute(['token' => $token]);

    // S-08: Passwort-Reset protokollieren (via=reset; IP/UA nur wenn Request da).
    $this->audit->logRequest($request, (int) $row['loginid'], 'password_change', [
      'via' => 'reset',
    ]);

    return ['success' => true];
  }
}
