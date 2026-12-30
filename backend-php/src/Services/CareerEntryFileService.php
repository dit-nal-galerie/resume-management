<?php
namespace App\Services;

use PDO;

/** Owns career-entry attachment validation, quota accounting and BLOB persistence. */
class CareerEntryFileService
{
  public function __construct(private PDO $db, private FileStorageService $files) {}

  private function parentColumn(string $type): string
  {
    return match ($type) {
      'education' => 'education_id',
      'experience' => 'experience_id',
      default => throw new \InvalidArgumentException('Invalid career entry type'),
    };
  }

  public function list(string $type, int $loginid, int $entryId): array
  {
    $userId = $this->ownerUserid($loginid);
    $parent = $this->parentColumn($type);
    $stmt = $this->db->prepare(
      "SELECT id, file_name AS name, mime_type AS mime, file_size AS size, display_order AS displayOrder, revision FROM career_entry_files WHERE userid = :user AND $parent = :entry ORDER BY display_order, id",
    );
    $stmt->execute(['user' => $userId, 'entry' => $entryId]);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
  }

  public function add(
    string $type,
    int $loginid,
    int $entryId,
    string $name,
    string $mime,
    string $content,
  ): array {
    $parent = $this->parentColumn($type);
    $file = $this->files->prepare($name, $mime, $content);
    // Career attachments preserve only a sanitized display label; storage remains BLOB-only.
    $file['name'] = $this->files->safeDisplayName($name, $file['mime']);
    return (new UserStorageLock())->run($this->db, $loginid, function () use (
      $parent,
      $loginid,
      $entryId,
      $file,
    ): array {
      $userId = $this->ownerUserid($loginid);
      $check = $this->db->prepare(
        'SELECT id FROM user_' .
          ($parent === 'education_id' ? 'education' : 'experience') .
          ' WHERE id = :entry AND userid = :user',
      );
      $check->execute(['entry' => $entryId, 'user' => $userId]);
      if (!$check->fetchColumn()) {
        throw new \OutOfBoundsException('Career entry not found');
      }
      $quota = new UploadQuotaService([
        fn(int $id): int => $this->sum(
          'SELECT COALESCE(SUM(LENGTH(photo)), 0) FROM users WHERE loginid = :id',
          $id,
        ),
        fn(int $id): int => $this->sum(
          'SELECT COALESCE(SUM(LENGTH(content)), 0) FROM documents WHERE loginid = :id',
          $id,
          true,
        ),
        fn(int $id): int => $this->sum(
          'SELECT COALESCE(SUM(file_size), 0) FROM career_entry_files WHERE userid = :id',
          $userId,
        ),
      ]);
      $quota->assertFits($loginid, $file['size']);
      $count = $this->db->prepare(
        "SELECT COUNT(*) FROM career_entry_files WHERE userid = :user AND $parent = :entry",
      );
      $count->execute(['user' => $userId, 'entry' => $entryId]);
      $order = (int) $count->fetchColumn();
      $stmt = $this->db->prepare(
        "INSERT INTO career_entry_files (userid, $parent, file_name, mime_type, file_size, display_order, content) VALUES (:user, :entry, :name, :mime, :size, :order, :content)",
      );
      $stmt->bindValue(':user', $userId, PDO::PARAM_INT);
      $stmt->bindValue(':entry', $entryId, PDO::PARAM_INT);
      $stmt->bindValue(':name', $file['name']);
      $stmt->bindValue(':mime', $file['mime']);
      $stmt->bindValue(':size', $file['size'], PDO::PARAM_INT);
      $stmt->bindValue(':order', $order, PDO::PARAM_INT);
      $stmt->bindValue(':content', $file['content'], PDO::PARAM_LOB);
      $stmt->execute();
      return [
        'id' => (int) $this->db->lastInsertId(),
        'name' => $file['name'],
        'mime' => $file['mime'],
        'size' => $file['size'],
        'displayOrder' => $order,
        'revision' => 1,
      ];
    });
  }

  private function sum(string $sql, int $userId, bool $optional = false): int
  {
    try {
      $stmt = $this->db->prepare($sql);
      $stmt->execute(['id' => $userId]);
      return (int) $stmt->fetchColumn();
    } catch (\PDOException $e) {
      if ($optional) {
        $driver = $this->db->getAttribute(PDO::ATTR_DRIVER_NAME);
        $info = $e->errorInfo ?? [];
        if (
          ($driver === 'sqlite' &&
            ($info[1] ?? null) === 1 &&
            ($info[2] ?? '') === 'no such table: documents') ||
          ($driver === 'mysql' &&
            ($info[0] ?? null) === '42S02' &&
            ($info[1] ?? null) === 1146 &&
            preg_match("/^Table '[^']+\\.documents' doesn't exist$/", $info[2] ?? '') === 1)
        ) {
          return 0;
        }
      }
      throw $e;
    }
  }

  public function get(string $type, int $userId, int $entryId, int $fileId): ?array
  {
    $userId = $this->ownerUserid($userId);
    $parent = $this->parentColumn($type);
    $stmt = $this->db->prepare(
      "SELECT file_name AS name, mime_type AS mime, content FROM career_entry_files WHERE id = :id AND userid = :user AND $parent = :entry",
    );
    $stmt->execute(['id' => $fileId, 'user' => $userId, 'entry' => $entryId]);
    $file = $stmt->fetch(PDO::FETCH_ASSOC);
    return $file ?: null;
  }

  public function delete(
    string $type,
    int $loginid,
    int $entryId,
    int $fileId,
    ?array $snapshot = null,
  ): bool {
    $parent = $this->parentColumn($type);
    return (new UserStorageLock())->run($this->db, $loginid, function () use (
      $parent,
      $loginid,
      $entryId,
      $fileId,
      $snapshot,
    ): bool {
      $userId = $this->ownerUserid($loginid);
      if ($snapshot !== null) {
        $this->assertCurrentSnapshot($parent, $userId, $entryId, $snapshot);
      }
      $stmt = $this->db->prepare(
        "DELETE FROM career_entry_files WHERE id = :id AND userid = :user AND $parent = :entry",
      );
      $stmt->execute(['id' => $fileId, 'user' => $userId, 'entry' => $entryId]);
      return $stmt->rowCount() > 0;
    });
  }

  /** Require the caller's complete, revisioned list to still match under the storage lock. */
  private function assertCurrentSnapshot(
    string $parent,
    int $userId,
    int $entryId,
    array $items,
  ): void {
    $current = $this->db->prepare(
      "SELECT id, revision FROM career_entry_files WHERE userid = :user AND $parent = :entry",
    );
    $current->execute(['user' => $userId, 'entry' => $entryId]);
    $actual = [];
    foreach ($current->fetchAll(PDO::FETCH_ASSOC) as $row) {
      $actual[(int) $row['id']] = (int) $row['revision'];
    }

    $expected = [];
    foreach ($items as $item) {
      if (
        !is_array($item) ||
        !isset($item['id'], $item['revision']) ||
        !is_numeric($item['id']) ||
        !is_numeric($item['revision']) ||
        (int) $item['id'] <= 0 ||
        (int) $item['revision'] <= 0 ||
        isset($expected[(int) $item['id']])
      ) {
        throw new \InvalidArgumentException('Invalid career file snapshot');
      }
      $expected[(int) $item['id']] = (int) $item['revision'];
    }
    ksort($actual);
    ksort($expected);
    if ($actual !== $expected) {
      throw new \DomainException('backend.error.conflict.staleCareerFiles');
    }
  }

  /** Optimistic reorder: every row must carry its current revision. */
  public function reorder(string $type, int $userId, int $entryId, array $items): bool
  {
    $parent = $this->parentColumn($type);
    return (new UserStorageLock())->run($this->db, $userId, function () use (
      $parent,
      $userId,
      $entryId,
      $items,
    ): bool {
      $userId = $this->ownerUserid($userId);
      $count = $this->db->prepare(
        "SELECT COUNT(*) FROM career_entry_files WHERE userid = :user AND $parent = :entry",
      );
      $count->execute(['user' => $userId, 'entry' => $entryId]);
      if ((int) $count->fetchColumn() !== count($items)) {
        throw new \DomainException('backend.error.conflict.staleCareerFiles');
      }
      $seen = [];
      $updates = [];
      foreach ($items as $order => $item) {
        if (
          !is_array($item) ||
          !isset($item['id'], $item['revision']) ||
          !is_numeric($item['id']) ||
          !is_numeric($item['revision'])
        ) {
          throw new \InvalidArgumentException('Invalid career file order');
        }
        if (isset($seen[(int) $item['id']])) {
          throw new \DomainException('backend.error.conflict.staleCareerFiles');
        }
        $seen[(int) $item['id']] = true;
        $check = $this->db->prepare(
          "SELECT id FROM career_entry_files WHERE id = :id AND userid = :user AND $parent = :entry AND revision = :revision",
        );
        $check->execute([
          'id' => (int) $item['id'],
          'user' => $userId,
          'entry' => $entryId,
          'revision' => (int) $item['revision'],
        ]);
        if (!$check->fetchColumn()) {
          throw new \DomainException('backend.error.conflict.staleCareerFiles');
        }
        $updates[] = [(int) $item['id'], (int) $item['revision'], $order];
      }
      foreach ($updates as [$id, $revision, $order]) {
        $stmt = $this->db->prepare(
          "UPDATE career_entry_files SET display_order = :order, revision = revision + 1 WHERE id = :id AND userid = :user AND $parent = :entry AND revision = :revision",
        );
        $stmt->execute([
          'order' => $order,
          'id' => $id,
          'user' => $userId,
          'entry' => $entryId,
          'revision' => $revision,
        ]);
      }
      return true;
    });
  }

  private function ownerUserid(int $loginid): int
  {
    $stmt = $this->db->prepare('SELECT userid FROM users WHERE loginid = :loginid');
    $stmt->execute(['loginid' => $loginid]);
    $userid = $stmt->fetchColumn();
    if ($userid === false) {
      throw new \OutOfBoundsException('User not found');
    }
    return (int) $userid;
  }
}
