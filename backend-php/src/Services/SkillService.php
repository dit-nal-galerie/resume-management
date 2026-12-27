<?php

declare(strict_types=1);

namespace App\Services;

use PDO;
use PDOException;

/** Compatibility adapter for the original /me/skills contract. */
final class SkillService
{
  public function __construct(private PDO $db) {}

  /** @return list<array{id:int,skillName:string,level:int,displayOrder:int}> */
  public function listForLogin(int $loginid): array
  {
    $userId = $this->userId($loginid);
    $stmt = $this->db->prepare(
      "SELECT i.id, i.name, i.level, i.display_order
       FROM skill_items i JOIN skill_lists l ON l.id = i.list_id
       WHERE i.userid = :userid AND l.category = 'other' AND l.title IS NULL
       ORDER BY i.display_order, i.id",
    );
    $stmt->execute(['userid' => $userId]);

    return array_map(
      static fn(array $row): array => [
        'id' => (int) $row['id'],
        'skillName' => $row['name'],
        'level' => self::legacyLevel($row['level']),
        'displayOrder' => (int) $row['display_order'],
      ],
      $stmt->fetchAll(PDO::FETCH_ASSOC),
    );
  }

  /** @return array{id:int,skillName:string,level:int,displayOrder:int} */
  public function add(int $loginid, string $name, int $level, int $order): array
  {
    $userId = $this->userId($loginid);
    $listId = $this->defaultOtherList($userId);
    try {
      $stmt = $this->db->prepare(
        'INSERT INTO skill_items (list_id, userid, name, name_key, level, show_level, display_order)
         VALUES (:list_id, :userid, :name, :name_key, :level, 0, :display_order)',
      );
      $stmt->execute([
        'list_id' => $listId,
        'userid' => $userId,
        'name' => $name,
        'name_key' => SkillListService::nameKey($name),
        'level' => (string) $level,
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
    $userId = $this->userId($loginid);
    $stmt = $this->db->prepare(
      "DELETE FROM skill_items WHERE id = :id AND userid = :userid
       AND list_id IN (SELECT id FROM skill_lists WHERE userid = :userid AND category = 'other' AND title IS NULL)",
    );
    $stmt->execute(['id' => $id, 'userid' => $userId]);

    return $stmt->rowCount() > 0;
  }

  private function userId(int $loginid): int
  {
    $stmt = $this->db->prepare('SELECT userid FROM users WHERE loginid = :loginid');
    $stmt->execute(['loginid' => $loginid]);
    $id = $stmt->fetchColumn();
    if ($id === false) {
      throw new \OutOfBoundsException('User unavailable');
    }
    return (int) $id;
  }

  private function defaultOtherList(int $userId): int
  {
    $find = $this->db->prepare(
      "SELECT id FROM skill_lists WHERE userid = :userid AND category = 'other' AND title IS NULL ORDER BY id LIMIT 1",
    );
    $find->execute(['userid' => $userId]);
    $id = $find->fetchColumn();
    if ($id !== false) {
      return (int) $id;
    }
    $insert = $this->db->prepare(
      "INSERT INTO skill_lists (userid, category, title, display_order) VALUES (:userid, 'other', NULL, 0)",
    );
    $insert->execute(['userid' => $userId]);
    return (int) $this->db->lastInsertId();
  }

  private static function legacyLevel(mixed $level): int
  {
    return is_string($level) && preg_match('/^[1-5]$/D', $level) ? (int) $level : 1;
  }

  private function isUniqueViolation(PDOException $error): bool
  {
    $message = strtolower($error->getMessage());
    return str_contains($message, 'unique') || str_contains($message, 'duplicate entry');
  }
}

final class SkillConflict extends \RuntimeException {}
