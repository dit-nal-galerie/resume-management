<?php
namespace App\Services;

use PDO;

/**
 * Serializes every quota-affecting mutation per user.
 *
 * Protocol for photo and future document uploads: begin this lock scope before
 * reading any quota inputs; on MySQL/InnoDB lock the user's users row with
 * SELECT ... FOR UPDATE; then calculate the post-mutation total and write all
 * affected BLOB rows before commit. Every upload path must use this same lock.
 * SQLite uses BEGIN IMMEDIATE so the write reservation is obtained before the
 * quota read (SQLite does not support row-level FOR UPDATE).
 */
class UserStorageLock
{
  public function run(PDO $db, int $loginid, callable $operation): mixed
  {
    $driver = $db->getAttribute(PDO::ATTR_DRIVER_NAME);
    $sqliteTransaction = $driver === 'sqlite';
    if ($sqliteTransaction) {
      $db->exec('BEGIN IMMEDIATE');
    } else {
      $db->beginTransaction();
    }

    try {
      if ($driver !== 'sqlite') {
        $stmt = $db->prepare('SELECT loginid FROM users WHERE loginid = :loginid FOR UPDATE');
        $stmt->execute(['loginid' => $loginid]);
        if ($stmt->fetchColumn() === false) {
          throw new \OutOfBoundsException('User not found');
        }
      }

      $result = $operation();
      if ($sqliteTransaction) {
        $db->exec('COMMIT');
      } else {
        $db->commit();
      }
      return $result;
    } catch (\Throwable $error) {
      if ($sqliteTransaction) {
        // PDO::inTransaction()/commit() do not consistently recognize a
        // transaction opened with SQLite's BEGIN IMMEDIATE via exec().
        try {
          $db->exec('ROLLBACK');
        } catch (\PDOException) {
          // Preserve the original operation error when no transaction remains.
        }
      } elseif ($db->inTransaction()) {
        $db->rollBack();
      }
      throw $error;
    }
  }
}
