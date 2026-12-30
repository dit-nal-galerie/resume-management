<?php
declare(strict_types=1);

// Test-only router: nothing reaches Slim until the backend process itself has
// checked both its effective config and the connected database for this request.
require __DIR__ . '/../../../backend-php/vendor/autoload.php';
require __DIR__ . '/serverUuidGuard.php';

use App\Config\ConfigLoader;
use App\Config\DB;

try {
  $marker = getenv('REAL_STACK_MARKER');
  $instance = getenv('REAL_STACK_INSTANCE');
  if (
    getenv('APP_ENV') !== 'ki' ||
    getenv('DB_DATABASE') !== 'bewerbungs_test' ||
    !is_string($marker) ||
    !preg_match('/^realstack-[a-f0-9]{32}$/D', $marker) ||
    !is_string($instance) ||
    !preg_match('/^[a-f0-9]{64}$/D', $instance)
  ) {
    throw new RuntimeException('Invalid harness configuration');
  }
  $config = ConfigLoader::load('ki');
  if (
    $config['DB_NAME'] !== 'bewerbungs_test' ||
    !in_array($config['DB_HOST'], ['localhost', '127.0.0.1'], true) ||
    (string) $config['DB_PORT'] !== getenv('REAL_STACK_DB_PORT')
  ) {
    throw new RuntimeException('Invalid database target');
  }
  $db = new PDO(DB::dsn($config), $config['DB_USER'], $config['DB_PASSWORD'], DB::sslOptions());
  $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
  if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'bewerbungs_test') {
    throw new RuntimeException('Unexpected connected database');
  }
  assertRealStackServerUuid(
    getenv('REAL_STACK_DB_SERVER_UUID'),
    fn(string $sql) => $db->query($sql)->fetchColumn(),
  );
  // Refuse to create an entry if the attachment migration is not installed:
  // otherwise cleanup might be unable to inspect cascading attachments.
  $db->query('SELECT id, userid, institution FROM user_education LIMIT 0');
  $db->query('SELECT id, education_id, file_name FROM career_entry_files LIMIT 0');

  $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
  $method = $_SERVER['REQUEST_METHOD'];
  if ($path === '/__real_stack_ready' && $method === 'GET') {
    header('Content-Type: text/plain');
    echo $instance;
    return;
  }

  // Whitelist mutations. Even a selector failure or an accidental UI action
  // cannot delete/edit an existing entry or attachment from the account.
  if (!in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
    if ($method === 'POST' && $path === '/me/education') {
      $body = json_decode((string) file_get_contents('php://input'), true);
      if (!is_array($body) || ($body['institution'] ?? null) !== $marker) {
        throw new RuntimeException('Unmarked entry');
      }
      $check = $db->prepare('SELECT COUNT(*) FROM user_education WHERE institution = ?');
      $check->execute([$marker]);
      if ((int) $check->fetchColumn() !== 0) {
        throw new RuntimeException('Marker already exists');
      }
    } elseif (
      preg_match('#^/me/education/([1-9][0-9]*)(?:/files(?:/[1-9][0-9]*)?)?$#D', $path, $match)
    ) {
      $check = $db->prepare('SELECT institution FROM user_education WHERE id = ?');
      $check->execute([$match[1]]);
      if ($check->fetchColumn() !== $marker) {
        throw new RuntimeException('Entry is not owned by this test run');
      }
      if ($method === 'DELETE' && $path === '/me/education/' . $match[1]) {
        // All application attachment uploads take this same user-row lock.
        // Keep it through Slim's entry deletion so a concurrent upload cannot
        // appear between this check and the cascading delete.
        $db->beginTransaction();
        $owner = $db->prepare('SELECT userid FROM user_education WHERE id = ?');
        $owner->execute([$match[1]]);
        $userid = $owner->fetchColumn();
        $lock = $db->prepare('SELECT loginid FROM users WHERE userid = ? FOR UPDATE');
        $lock->execute([$userid]);
        if ($lock->fetchColumn() === false) {
          throw new RuntimeException('Entry owner missing');
        }
        $check = $db->prepare('SELECT institution FROM user_education WHERE id = ? AND userid = ?');
        $check->execute([$match[1], $userid]);
        if ($check->fetchColumn() !== $marker) {
          throw new RuntimeException('Entry changed');
        }
        $check = $db->prepare('SELECT file_name FROM career_entry_files WHERE education_id = ?');
        $check->execute([$match[1]]);
        foreach ($check->fetchAll(PDO::FETCH_COLUMN) as $filename) {
          if ($filename !== $marker . '.pdf') {
            throw new RuntimeException('Entry contains a foreign attachment');
          }
        }
      }
      if ($method === 'DELETE' && preg_match('#/files/([1-9][0-9]*)$#D', $path, $file)) {
        $check = $db->prepare(
          'SELECT file_name FROM career_entry_files WHERE id = ? AND education_id = ?',
        );
        $check->execute([$file[1], $match[1]]);
        if ($check->fetchColumn() !== $marker . '.pdf') {
          throw new RuntimeException('Attachment is not owned by this test run');
        }
      }
    } elseif (!($method === 'POST' && in_array($path, ['/login', '/me/consent'], true))) {
      throw new RuntimeException('Mutation not permitted by harness');
    }
  }
} catch (Throwable $e) {
  http_response_code(503);
  header('Content-Type: text/plain');
  echo 'Real-stack safety guard rejected request';
  return;
}

require __DIR__ . '/../../../backend-php/public/index.php';
if ($db->inTransaction()) {
  $db->commit();
}
