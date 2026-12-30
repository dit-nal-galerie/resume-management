<?php

declare(strict_types=1);

namespace App\Services;

use PDO;

/** Builds and persists a user's bounded, deterministic profile keyword list. */
final class ProfileKeywordService
{
  private const MAX_KEYWORDS = 20;
  private const STOPWORDS = [
    'de' => [
      'aber',
      'alle',
      'als',
      'also',
      'am',
      'an',
      'auch',
      'auf',
      'aus',
      'bei',
      'bin',
      'bis',
      'das',
      'dass',
      'dem',
      'den',
      'der',
      'des',
      'die',
      'dies',
      'doch',
      'ein',
      'eine',
      'einem',
      'einen',
      'einer',
      'eines',
      'er',
      'es',
      'für',
      'hat',
      'ich',
      'im',
      'in',
      'ist',
      'mit',
      'nicht',
      'oder',
      'sein',
      'sich',
      'sie',
      'und',
      'von',
      'war',
      'wie',
      'zu',
    ],
    'en' => [
      'a',
      'about',
      'an',
      'and',
      'are',
      'as',
      'at',
      'be',
      'by',
      'for',
      'from',
      'has',
      'have',
      'in',
      'is',
      'it',
      'of',
      'on',
      'or',
      'that',
      'the',
      'this',
      'to',
      'was',
      'were',
      'with',
    ],
  ];

  public function __construct(private PDO $db) {}

  /** @return list<string> */
  public function generate(int $loginid, int $limit = self::MAX_KEYWORDS): array
  {
    if ($limit < 1 || $limit > self::MAX_KEYWORDS) {
      throw new \InvalidArgumentException('Invalid keyword limit');
    }

    $userId = $this->userId($loginid);
    $sources = [];
    $stmt = $this->db->prepare(
      'SELECT i.name FROM skill_items i JOIN skill_lists l ON l.id = i.list_id AND l.userid = i.userid
       WHERE i.userid = :userid ORDER BY i.display_order, i.id',
    );
    $stmt->execute(['userid' => $userId]);
    $sources = array_merge($sources, $stmt->fetchAll(PDO::FETCH_COLUMN));

    foreach (
      [
        'SELECT employer, position, responsibilities FROM user_experience WHERE userid = :userid ORDER BY start_date, id',
        'SELECT institution, field_of_study, qualification FROM user_education WHERE userid = :userid ORDER BY start_date, id',
      ]
      as $sql
    ) {
      $stmt = $this->db->prepare($sql);
      $stmt->execute(['userid' => $userId]);
      foreach ($stmt->fetchAll(PDO::FETCH_NUM) as $row) {
        $sources = array_merge($sources, $row);
      }
    }

    $counts = [];
    $order = [];
    foreach ($sources as $source) {
      if (!is_string($source)) {
        continue;
      }
      preg_match_all('/[\p{L}\p{N}][\p{L}\p{N}\p{M}+#.-]*/u', mb_strtolower($source), $matches);
      foreach ($matches[0] as $term) {
        $term = trim($term, '.-');
        if (
          mb_strlen($term) < 2 ||
          in_array($term, self::STOPWORDS['de'], true) ||
          in_array($term, self::STOPWORDS['en'], true)
        ) {
          continue;
        }
        if (!array_key_exists($term, $counts)) {
          $counts[$term] = 0;
          $order[$term] = count($order);
        }
        $counts[$term]++;
      }
    }
    uksort(
      $counts,
      static fn(string $a, string $b): int => $counts[$b] <=> $counts[$a] ?:
      $order[$a] <=> $order[$b],
    );
    $keywords = array_slice(array_keys($counts), 0, $limit);
    $this->save($loginid, $keywords);
    return $keywords;
  }

  /** @param list<mixed> $keywords @return list<string> */
  public function save(int $loginid, array $keywords): array
  {
    if (count($keywords) > self::MAX_KEYWORDS) {
      throw new \InvalidArgumentException('Too many keywords');
    }
    $normalized = [];
    foreach ($keywords as $keyword) {
      if (!is_string($keyword) || trim($keyword) === '' || mb_strlen(trim($keyword)) > 100) {
        throw new \InvalidArgumentException('Invalid keyword');
      }
      $term = mb_strtolower(trim($keyword));
      if (preg_match('/^[\p{L}\p{N}][\p{L}\p{N}\p{M}+#.-]*$/u', $term) !== 1) {
        throw new \InvalidArgumentException('Invalid keyword');
      }
      if (!in_array($term, $normalized, true)) {
        $normalized[] = $term;
      }
    }
    $joined = implode(',', $normalized);
    if (mb_strlen($joined) > 500) {
      throw new \InvalidArgumentException('Keyword list too long');
    }
    $userId = $this->userId($loginid);
    $stmt = $this->db->prepare('UPDATE users SET keywords = :keywords WHERE userid = :userid');
    $stmt->execute(['keywords' => $joined, 'userid' => $userId]);
    return $normalized;
  }

  /** @return list<string> */
  public function saved(int $loginid): array
  {
    $stmt = $this->db->prepare('SELECT keywords FROM users WHERE loginid = :loginid');
    $stmt->execute(['loginid' => $loginid]);
    $value = $stmt->fetchColumn();
    if ($value === false) {
      throw new \OutOfBoundsException('User unavailable');
    }
    return $value === null || $value === '' ? [] : explode(',', (string) $value);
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
}
