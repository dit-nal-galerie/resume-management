<?php
namespace App\Services;

use PDO;

/** Database operations for the authenticated user's profile photo. */
class PhotoService
{
  public function __construct(private PDO $db, private FileStorageService $files) {}

  public function save(int $loginid, string $name, string $mime, string $content): void
  {
    $photo = $this->files->prepareImage($name, $mime, $content);
    (new UserStorageLock())->run($this->db, $loginid, function () use ($loginid, $photo): void {
      $stmt = $this->db->prepare('SELECT LENGTH(photo) FROM users WHERE loginid = :loginid');
      $stmt->execute(['loginid' => $loginid]);
      if ($stmt->fetchColumn() === false) {
        throw new \OutOfBoundsException('User not found');
      }

      // Replacement is accounted for as the post-write photo size.
      $quota = new UploadQuotaService([
        fn(int $id): int => $this->documentBytes($id),
        fn(int $id): int => $this->careerFileBytes($id),
      ]);
      if ($quota->getUsedBytes($loginid) + $photo['size'] > UploadQuotaService::QUOTA_BYTES) {
        throw new UploadException('backend.error.validation.quotaExceeded');
      }

      $update = $this->db->prepare('UPDATE users SET photo = :photo WHERE loginid = :loginid');
      $update->bindValue(':photo', $photo['content'], PDO::PARAM_LOB);
      $update->bindValue(':loginid', $loginid, PDO::PARAM_INT);
      $update->execute();
    });
  }

  private function careerFileBytes(int $loginid): int
  {
    try {
      $stmt = $this->db->prepare(
        'SELECT COALESCE(SUM(f.file_size), 0) FROM career_entry_files f JOIN users u ON u.userid = f.userid WHERE u.loginid = :loginid',
      );
      $stmt->execute(['loginid' => $loginid]);
      return (int) $stmt->fetchColumn();
    } catch (\PDOException $error) {
      $info = $error->errorInfo ?? [];
      if (
        $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite' &&
        ($info[1] ?? null) === 1 &&
        str_contains($info[2] ?? '', 'no such table: career_entry_files')
      ) {
        return 0;
      }
      if (
        $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' &&
        ($info[1] ?? null) === 1146 &&
        preg_match("/^Table '[^']+\\.career_entry_files' doesn't exist$/", $info[2] ?? '') === 1
      ) {
        return 0;
      }
      throw $error;
    }
  }

  private function documentBytes(int $loginid): int
  {
    try {
      $stmt = $this->db->prepare(
        'SELECT COALESCE(SUM(LENGTH(content)), 0) FROM documents WHERE loginid = :loginid',
      );
      $stmt->execute(['loginid' => $loginid]);
      return (int) $stmt->fetchColumn();
    } catch (\PDOException $error) {
      $driver = $this->db->getAttribute(PDO::ATTR_DRIVER_NAME);
      $info = $error->errorInfo ?? [];
      // Only the optional documents table being absent is expected before that feature is installed.
      if (
        ($driver === 'sqlite' &&
          ($info[1] ?? null) === 1 &&
          ($info[2] ?? '') === 'no such table: documents') ||
        ($driver === 'mysql' &&
          ($info[1] ?? null) === 1146 &&
          preg_match("/^Table '[^']+\\.documents' doesn't exist$/", $info[2] ?? '') === 1)
      ) {
        return 0;
      }
      throw $error;
    }
  }

  public function get(int $loginid): ?array
  {
    $stmt = $this->db->prepare('SELECT photo FROM users WHERE loginid = :loginid');
    $stmt->execute(['loginid' => $loginid]);
    $photo = $stmt->fetchColumn();
    return $photo === false || $photo === null
      ? null
      : ['content' => $photo, 'mime' => $this->mime($photo)];
  }

  public function delete(int $loginid): bool
  {
    $stmt = $this->db->prepare('UPDATE users SET photo = NULL WHERE loginid = :loginid');
    $stmt->execute(['loginid' => $loginid]);
    return $stmt->rowCount() > 0;
  }

  private function mime(string $content): string
  {
    $finfo = new \finfo(FILEINFO_MIME_TYPE);
    return (string) $finfo->buffer($content);
  }
}
