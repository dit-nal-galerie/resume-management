<?php

declare(strict_types=1);

namespace App\Services;

use PDO;
use PDOException;

/** Owner-scoped operations for profile skills. */
final class SkillService
{
  public function __construct(private PDO $db) {}

  /** @return list<array{id: int, skillName: string, level: int, displayOrder: int}> */
  public function listForLogin(int $loginid): array
  {
    $userid = $this->userId($loginid);
    $stmt = $this->db->prepare(
      'SELECT id, skill_name, level, display_order FROM user_skills
       WHERE userid = :userid ORDER BY display_order, id',
    );
    $stmt->execute(['userid' => $userid]);

    return array_map(
      static fn(array $row): array => [
        'id' => (int) $row['id'],
        'skillName' => $row['skill_name'],
        'level' => (int) $row['level'],
        'displayOrder' => (int) $row['display_order'],
      ],
      $stmt->fetchAll(PDO::FETCH_ASSOC),
    );
  }

  /** @return array{id: int, skillName: string, level: int, displayOrder: int} */
  public function add(int $loginid, string $name, int $level, int $order): array
  {
    $userid = $this->userId($loginid);
    try {
      $stmt = $this->db->prepare(
        'INSERT INTO user_skills (userid, skill_name, level, display_order)
         VALUES (:userid, :name, :level, :display_order)',
      );
      $stmt->execute([
        'userid' => $userid,
        'name' => $name,
        'level' => $level,
        'display_order' => $order,
      ]);
    } catch (PDOException $error) {
      if ($this->isUniqueViolation($error)) {
        throw new SkillConflict();
      }
      throw $error;
    }

    return [
      'id' => (int) $this->db->lastInsertId(),
      'skillName' => $name,
      'level' => $level,
      'displayOrder' => $order,
    ];
  }

  public function delete(int $loginid, int $id): bool
  {
    $userid = $this->userId($loginid);
    $stmt = $this->db->prepare('DELETE FROM user_skills WHERE id = :id AND userid = :userid');
    $stmt->execute(['id' => $id, 'userid' => $userid]);

    return $stmt->rowCount() > 0;
  }

  private function userId(int $loginid): int
  {
    $stmt = $this->db->prepare('SELECT userid FROM users WHERE loginid = :loginid');
    $stmt->execute(['loginid' => $loginid]);
    $ids = $stmt->fetchAll(PDO::FETCH_COLUMN);
    if (count($ids) !== 1) {
      throw new \OutOfBoundsException('User unavailable');
    }

    return (int) $ids[0];
  }

  private function isUniqueViolation(PDOException $error): bool
  {
    if ((string) $error->getCode() !== '23000' && (string) $error->getCode() !== '19') {
      return false;
    }
    // Both SQLite and MySQL report unique-constraint details in driver text;
    // do not convert FK/check/other integrity failures into duplicate errors.
    $message = strtolower($error->getMessage());

    return str_contains($message, 'unique') ||
      str_contains($message, 'duplicate entry') ||
      str_contains($message, 'uq_user_skills_user_name');
  }
}

final class SkillConflict extends \RuntimeException {}
