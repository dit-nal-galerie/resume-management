<?php
namespace App\Services;

use PDO;

/** Resolve a JWT login ID only when it maps unambiguously to one profile. */
final class WorkflowOwner
{
  /** null = missing profile, false = ambiguous profile. */
  public static function resolve(PDO $db, int $loginid): int|false|null
  {
    $stmt = $db->prepare('SELECT userid FROM users WHERE loginid = :loginid LIMIT 2');
    $stmt->execute(['loginid' => $loginid]);
    $rows = $stmt->fetchAll(PDO::FETCH_COLUMN);
    if (count($rows) > 1) {
      return false;
    }
    return count($rows) === 1 ? (int) $rows[0] : null;
  }
}
