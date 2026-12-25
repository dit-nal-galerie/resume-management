<?php
namespace App\Services;

use PDO;

class BiographyService
{
  private const CATEGORIES = [
    'education' => ['Schule', 'Studium', 'Weiterbildung'],
    'experience' => ['Arbeit'],
  ];

  private const FIELDS = [
    'education' => ['institution', 'field_of_study', 'qualification'],
    'experience' => ['employer', 'position', 'responsibilities'],
  ];

  public function __construct(private PDO $db) {}

  public function validate(string $type, array $data): ?array
  {
    if (!isset(self::FIELDS[$type])) {
      return null;
    }
    $category = $data['category'] ?? null;
    if (!is_string($category) || !in_array($category, self::CATEGORIES[$type], true)) {
      return null;
    }
    $result = [];
    foreach (self::FIELDS[$type] as $field) {
      $value = $data[$field] ?? null;
      if (!is_string($value) || trim($value) === '' || preg_match('//u', $value) !== 1) {
        return null;
      }
      if ($field !== 'responsibilities' && preg_match_all('/./us', $value) > 255) {
        return null;
      }
      // MySQL TEXT holds at most 65535 bytes.
      if ($field === 'responsibilities' && strlen($value) > 65535) {
        return null;
      }
      $result[$field] = $value;
    }
    $start = $data['start_date'] ?? null;
    $end = $data['end_date'] ?? null;
    if (!$this->validDate($start) || ($end !== null && !$this->validDate($end))) {
      return null;
    }
    if ($end !== null && $end < $start) {
      return null;
    }
    $result['start_date'] = $start;
    $result['end_date'] = $end;
    $result['category'] = $category;
    return $result;
  }

  private function validDate(mixed $value): bool
  {
    if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) {
      return false;
    }
    [$year, $month, $day] = array_map('intval', explode('-', $value));
    return $year >= 1000 && checkdate($month, $day, $year);
  }

  public function list(string $type, int $loginid): array
  {
    $table = $this->table($type);
    $fields =
      'e.category, ' . implode(', ', array_map(fn($field) => "e.$field", self::FIELDS[$type]));
    $stmt = $this->db->prepare(
      "SELECT e.id, e.start_date, e.end_date, $fields FROM $table e JOIN users u ON u.userid = e.userid WHERE u.loginid = ? ORDER BY e.start_date DESC, e.id DESC",
    );
    $stmt->execute([$loginid]);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
  }

  public function get(string $type, int $loginid, int $id): ?array
  {
    $table = $this->table($type);
    $fields =
      'e.category, ' . implode(', ', array_map(fn($field) => "e.$field", self::FIELDS[$type]));
    $stmt = $this->db->prepare(
      "SELECT e.id, e.start_date, e.end_date, $fields FROM $table e JOIN users u ON u.userid = e.userid WHERE u.loginid = ? AND e.id = ?",
    );
    $stmt->execute([$loginid, $id]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
  }

  public function create(string $type, int $loginid, array $data): ?array
  {
    $table = $this->table($type);
    $columns = array_keys($data);
    $names = implode(', ', $columns);
    $params = implode(', ', array_fill(0, count($columns), '?'));
    $stmt = $this->db->prepare(
      "INSERT INTO $table (userid, $names) SELECT userid, $params FROM users WHERE loginid = ?",
    );
    $stmt->execute([...array_values($data), $loginid]);
    return $stmt->rowCount() ? $this->get($type, $loginid, (int) $this->db->lastInsertId()) : null;
  }

  public function update(string $type, int $loginid, int $id, array $data): ?array
  {
    $table = $this->table($type);
    $set = implode(', ', array_map(fn($field) => "$field = ?", array_keys($data)));
    $stmt = $this->db->prepare(
      "UPDATE $table SET $set WHERE id = ? AND userid IN (SELECT userid FROM users WHERE loginid = ?)",
    );
    $stmt->execute([...array_values($data), $id, $loginid]);
    return $this->get($type, $loginid, $id);
  }

  public function delete(string $type, int $loginid, int $id): bool
  {
    $table = $this->table($type);
    $stmt = $this->db->prepare(
      "DELETE FROM $table WHERE id = ? AND userid IN (SELECT userid FROM users WHERE loginid = ?)",
    );
    $stmt->execute([$id, $loginid]);
    return $stmt->rowCount() > 0;
  }

  private function table(string $type): string
  {
    if (!isset(self::FIELDS[$type])) {
      throw new \InvalidArgumentException('Invalid biography type');
    }
    return 'user_' . $type;
  }
}
