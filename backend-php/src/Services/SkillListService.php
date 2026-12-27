<?php

declare(strict_types=1);

namespace App\Services;

use PDO;
use PDOException;

/** Owner-scoped persistence for categorized skill lists and items. */
final class SkillListService
{
  public const CATEGORIES = ['professional', 'technical', 'soft', 'languages', 'other'];
  private const GENERAL_LEVELS = ['basic', 'intermediate', 'advanced', 'expert'];
  // Keep the published German value while accepting its English equivalent.
  private const LANGUAGE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Muttersprache', 'native'];

  public function __construct(private PDO $db) {}

  public static function validCategory(mixed $category): bool
  {
    return is_string($category) && in_array($category, self::CATEGORIES, true);
  }

  /** @return array<string, bool> */
  public function levelPreferences(int $loginid): array
  {
    $userId = $this->userId($loginid);
    $preferences = array_fill_keys(self::CATEGORIES, false);
    foreach (['professional', 'technical', 'soft', 'languages'] as $category) {
      $preferences[$category] = true;
    }
    $stmt = $this->db->prepare(
      'SELECT category, show_level FROM skill_level_preferences WHERE userid = :userid',
    );
    $stmt->execute(['userid' => $userId]);
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
      $preferences[$row['category']] = (bool) $row['show_level'];
    }
    return $preferences;
  }

  public function setLevelPreference(int $loginid, string $category, bool $showLevel): array
  {
    $userId = $this->userId($loginid);
    $sql =
      'INSERT INTO skill_level_preferences (userid, category, show_level) VALUES (:userid, :category, :show_level) ';
    $sql .=
      $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite'
        ? 'ON CONFLICT(userid, category) DO UPDATE SET show_level = excluded.show_level'
        : 'ON DUPLICATE KEY UPDATE show_level = VALUES(show_level)';
    $stmt = $this->db->prepare($sql);
    $stmt->execute([
      'userid' => $userId,
      'category' => $category,
      'show_level' => $showLevel ? 1 : 0,
    ]);
    return ['category' => $category, 'showLevel' => $showLevel];
  }

  /** @return list<array<string, mixed>> */
  public function lists(int $loginid): array
  {
    $userId = $this->userId($loginid);
    $stmt = $this->db->prepare(
      'SELECT id, category, title, display_order FROM skill_lists WHERE userid = :userid ORDER BY category, display_order, id',
    );
    $stmt->execute(['userid' => $userId]);
    return array_map(
      fn(array $row): array => $this->listShape($row),
      $stmt->fetchAll(PDO::FETCH_ASSOC),
    );
  }

  public function createList(int $loginid, string $category, ?string $title, int $order): array
  {
    if ($title !== null && $category !== 'technical') {
      throw new \InvalidArgumentException('Titles are only allowed for technical lists');
    }
    $userId = $this->userId($loginid);
    $stmt = $this->db->prepare(
      'INSERT INTO skill_lists (userid, category, title, display_order) VALUES (:userid, :category, :title, :display_order)',
    );
    $stmt->execute([
      'userid' => $userId,
      'category' => $category,
      'title' => $title,
      'display_order' => $order,
    ]);
    return [
      'id' => (int) $this->db->lastInsertId(),
      'category' => $category,
      'title' => $title,
      'displayOrder' => $order,
    ];
  }

  public function updateList(
    int $loginid,
    int $id,
    string $category,
    ?string $title,
    int $order,
  ): bool {
    if ($title !== null && $category !== 'technical') {
      throw new \InvalidArgumentException('Titles are only allowed for technical lists');
    }
    $userId = $this->userId($loginid);
    $this->db->beginTransaction();
    try {
      $sql = 'SELECT id FROM skill_lists WHERE id = :id AND userid = :userid';
      if ($this->db->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'sqlite') {
        $sql .= ' FOR UPDATE';
      }
      $lock = $this->db->prepare($sql);
      $lock->execute(['id' => $id, 'userid' => $userId]);
      if ($lock->fetchColumn() === false) {
        $this->db->rollBack();
        return false;
      }
      $levels = $this->db->prepare('SELECT level FROM skill_items WHERE list_id = :id');
      $levels->execute(['id' => $id]);
      foreach ($levels->fetchAll(PDO::FETCH_COLUMN) as $level) {
        if (!$this->validLevel($category, $level === null ? null : (string) $level)) {
          throw new \InvalidArgumentException('Existing level is invalid for category');
        }
      }
      $stmt = $this->db->prepare(
        'UPDATE skill_lists SET category = :category, title = :title, display_order = :display_order WHERE id = :id AND userid = :userid',
      );
      $stmt->execute([
        'category' => $category,
        'title' => $title,
        'display_order' => $order,
        'id' => $id,
        'userid' => $userId,
      ]);
      $this->db->commit();
      return true;
    } catch (\Throwable $error) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      throw $error;
    }
  }

  public function deleteList(int $loginid, int $id): bool
  {
    $userId = $this->userId($loginid);
    $stmt = $this->db->prepare('DELETE FROM skill_lists WHERE id = :id AND userid = :userid');
    $stmt->execute(['id' => $id, 'userid' => $userId]);
    return $stmt->rowCount() > 0;
  }

  /** @return list<array<string, mixed>> */
  public function items(int $loginid, int $listId): array
  {
    $userId = $this->userId($loginid);
    $category = $this->ownedCategory($userId, $listId);
    if ($category === null) {
      throw new \OutOfBoundsException('List not found');
    }
    $stmt = $this->db->prepare(
      'SELECT i.id, i.list_id, i.name, i.level, i.show_level, i.display_order FROM skill_items i JOIN skill_lists l ON l.id = i.list_id WHERE i.list_id = :list_id AND l.userid = :userid ORDER BY i.display_order, i.id',
    );
    $stmt->execute(['list_id' => $listId, 'userid' => $userId]);
    $showLevel = $this->levelPreferences($loginid)[$category];
    return array_map(
      fn(array $row): array => $this->itemShape($row, $showLevel),
      $stmt->fetchAll(PDO::FETCH_ASSOC),
    );
  }

  /** @param list<array{name:string,level:?string,showLevel:bool,displayOrder:int}> $items */
  public function addItems(int $loginid, int $listId, array $items): array
  {
    $userId = $this->userId($loginid);
    $this->db->beginTransaction();
    try {
      $lockSql = 'SELECT category FROM skill_lists WHERE id = :id AND userid = :userid';
      if ($this->db->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'sqlite') {
        $lockSql .= ' FOR UPDATE';
      }
      $lock = $this->db->prepare($lockSql);
      $lock->execute(['id' => $listId, 'userid' => $userId]);
      $category = $lock->fetchColumn();
      if ($category === false) {
        throw new \OutOfBoundsException('List not found');
      }
      foreach ($items as &$item) {
        if (!$this->validLevel((string) $category, $item['level'])) {
          throw new \InvalidArgumentException('Invalid level');
        }
        $item['nameKey'] = self::nameKey($item['name']);
        // Legacy item-level flags are retained in storage only, never treated as policy.
        $item['showLevel'] = $this->levelPreferences($loginid)[(string) $category];
      }
      unset($item);
      $insert = $this->db->prepare(
        'INSERT INTO skill_items (userid, list_id, name, name_key, level, show_level, display_order) VALUES (:userid, :list_id, :name, :name_key, :level, :show_level, :display_order)',
      );
      $created = [];
      foreach ($items as $item) {
        $insert->bindValue(':userid', $userId, PDO::PARAM_INT);
        $insert->bindValue(':list_id', $listId, PDO::PARAM_INT);
        $insert->bindValue(':name', $item['name'], PDO::PARAM_STR);
        $insert->bindValue(':name_key', $item['nameKey'], PDO::PARAM_LOB);
        $insert->bindValue(':level', $item['level']);
        $insert->bindValue(':show_level', $item['showLevel'] ? 1 : 0, PDO::PARAM_INT);
        $insert->bindValue(':display_order', $item['displayOrder'], PDO::PARAM_INT);
        try {
          $insert->execute();
        } catch (PDOException $error) {
          if ($this->isNameConflict($error)) {
            throw new SkillListNameConflict();
          }
          throw $error;
        }
        $created[] = ['id' => (int) $this->db->lastInsertId(), 'listId' => $listId] + $item;
      }
      $this->db->commit();
      return $created;
    } catch (\Throwable $error) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      throw $error;
    }
  }

  public function updateItem(int $loginid, int $id, array $item): bool
  {
    $userId = $this->userId($loginid);
    $this->db->beginTransaction();
    try {
      $sql =
        'SELECT l.id, l.category FROM skill_items i JOIN skill_lists l ON l.id = i.list_id WHERE i.id = :id AND l.userid = :userid';
      if ($this->db->getAttribute(PDO::ATTR_DRIVER_NAME) !== 'sqlite') {
        $sql .= ' FOR UPDATE';
      }
      $stmt = $this->db->prepare($sql);
      $stmt->execute(['id' => $id, 'userid' => $userId]);
      $list = $stmt->fetch(PDO::FETCH_ASSOC);
      if ($list === false) {
        $this->db->rollBack();
        return false;
      }
      if (!$this->validLevel((string) $list['category'], $item['level'])) {
        throw new \InvalidArgumentException('Invalid level');
      }
      $item['showLevel'] = $this->levelPreferences($loginid)[(string) $list['category']];
      $stmt = $this->db->prepare(
        'UPDATE skill_items SET name = :name, name_key = :name_key, level = :level, show_level = :show_level, display_order = :display_order WHERE id = :id AND userid = :userid AND list_id = :list_id',
      );
      $stmt->bindValue(':name', $item['name'], PDO::PARAM_STR);
      $stmt->bindValue(':name_key', self::nameKey($item['name']), PDO::PARAM_LOB);
      $stmt->bindValue(':level', $item['level']);
      $stmt->bindValue(':show_level', $item['showLevel'] ? 1 : 0, PDO::PARAM_INT);
      $stmt->bindValue(':display_order', $item['displayOrder'], PDO::PARAM_INT);
      $stmt->bindValue(':id', $id, PDO::PARAM_INT);
      $stmt->bindValue(':userid', $userId, PDO::PARAM_INT);
      $stmt->bindValue(':list_id', (int) $list['id'], PDO::PARAM_INT);
      $stmt->execute();
      $this->db->commit();
    } catch (PDOException $error) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      if ($this->isNameConflict($error)) {
        throw new SkillListNameConflict();
      }
      throw $error;
    } catch (\Throwable $error) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      throw $error;
    }
    return true;
  }

  public function deleteItem(int $loginid, int $id): bool
  {
    $userId = $this->userId($loginid);
    $stmt = $this->db->prepare(
      'DELETE FROM skill_items WHERE id = :id AND list_id IN (SELECT id FROM skill_lists WHERE userid = :userid)',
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

  private function ownedCategory(int $userId, int $listId): ?string
  {
    $stmt = $this->db->prepare(
      'SELECT category FROM skill_lists WHERE id = :id AND userid = :userid',
    );
    $stmt->execute(['id' => $listId, 'userid' => $userId]);
    $category = $stmt->fetchColumn();
    return $category === false ? null : (string) $category;
  }

  private function ownsList(int $userId, int $id): bool
  {
    return $this->ownedCategory($userId, $id) !== null;
  }

  private function ownsItem(int $userId, int $id): bool
  {
    $stmt = $this->db->prepare(
      'SELECT 1 FROM skill_items i JOIN skill_lists l ON l.id = i.list_id WHERE i.id = :id AND l.userid = :userid',
    );
    $stmt->execute(['id' => $id, 'userid' => $userId]);
    return $stmt->fetchColumn() !== false;
  }

  private function validLevel(string $category, ?string $level): bool
  {
    if ($level === null) {
      return true;
    }
    return match ($category) {
      'professional', 'technical', 'soft' => in_array($level, self::GENERAL_LEVELS, true),
      'languages' => in_array($level, self::LANGUAGE_LEVELS, true),
      'other' => false,
      default => false,
    };
  }

  /** Canonical binary key: NFKC followed by full Unicode case folding. */
  public static function nameKey(string $name): string
  {
    $normalized = \Normalizer::normalize($name, \Normalizer::FORM_KC);
    if ($normalized === false) {
      throw new \InvalidArgumentException('Invalid Unicode skill name');
    }
    $key = mb_convert_case($normalized, MB_CASE_FOLD, 'UTF-8');
    if ($key === '' || strlen($key) > 400) {
      throw new \InvalidArgumentException('Invalid normalized skill name');
    }
    return $key;
  }

  private function isNameConflict(PDOException $error): bool
  {
    $message = strtolower($error->getMessage());
    return str_contains($message, 'uq_skill_items_user_name') ||
      str_contains(
        $message,
        'unique constraint failed: skill_items.userid, skill_items.name_key',
      ) ||
      str_contains($message, 'duplicate entry');
  }

  private function listShape(array $row): array
  {
    return [
      'id' => (int) $row['id'],
      'category' => $row['category'],
      'title' => $row['title'],
      'displayOrder' => (int) $row['display_order'],
    ];
  }

  private function itemShape(array $row, ?bool $showLevel = null): array
  {
    return [
      'id' => (int) $row['id'],
      'listId' => (int) $row['list_id'],
      'name' => $row['name'],
      'level' => $row['level'],
      'showLevel' => $showLevel ?? (bool) $row['show_level'],
      'displayOrder' => (int) $row['display_order'],
    ];
  }
}

final class SkillListNameConflict extends \RuntimeException {}
