<?php
declare(strict_types=1);

function realStackPositiveId(mixed $value): ?int
{
  if (
    (!is_int($value) && (!is_string($value) || preg_match('/^[1-9][0-9]*$/D', $value) !== 1)) ||
    filter_var($value, FILTER_VALIDATE_INT) === false ||
    (int) $value < 1
  ) {
    return null;
  }
  return (int) $value;
}

function assertRealStackKeywordAccount(mixed $row, string $marker, bool $writing): void
{
  if (
    !is_array($row) ||
    ($row['name'] ?? null) !== $marker ||
    !array_key_exists('keywords', $row)
  ) {
    throw new RuntimeException('Keyword account marker mismatch');
  }
  if ($writing && $row['keywords'] !== null && $row['keywords'] !== '') {
    throw new RuntimeException('Run account keywords are not empty');
  }
}

/** Match decoded verified claims against an injected DB-shaped row. */
function realStackClaimsMatchAccount(
  mixed $claims,
  mixed $account,
  string $login,
  string $email,
): bool {
  if (!is_object($claims) || !is_array($account)) {
    return false;
  }
  $loginid = realStackPositiveId($claims->loginid ?? null);
  $userid = realStackPositiveId($claims->userId ?? null);
  return $loginid !== null &&
    $userid !== null &&
    $loginid === realStackPositiveId($account['loginid'] ?? null) &&
    $userid === realStackPositiveId($account['userid'] ?? null) &&
    ($claims->loginname ?? null) === $login &&
    ($account['loginname'] ?? null) === $login &&
    ($account['email'] ?? null) === $email;
}

/** Recheck the education target's exact id, marker, loginid and userid. */
function realStackEducationMatchesAccount(
  mixed $claims,
  mixed $account,
  mixed $education,
  string $login,
  string $email,
  string $marker,
  int $entryId,
): bool {
  if (!realStackClaimsMatchAccount($claims, $account, $login, $email) || !is_array($education)) {
    return false;
  }
  return realStackPositiveId($education['id'] ?? null) === $entryId &&
    ($education['institution'] ?? null) === $marker &&
    realStackPositiveId($education['loginid'] ?? null) ===
      realStackPositiveId($account['loginid']) &&
    realStackPositiveId($education['userid'] ?? null) === realStackPositiveId($account['userid']);
}

function realStackExperienceMatchesAccount(
  mixed $claims,
  mixed $account,
  mixed $experience,
  string $login,
  string $email,
  string $marker,
  int $entryId,
): bool {
  if (!realStackClaimsMatchAccount($claims, $account, $login, $email) || !is_array($experience)) {
    return false;
  }
  return realStackPositiveId($experience['id'] ?? null) === $entryId &&
    ($experience['employer'] ?? null) === $marker &&
    realStackPositiveId($experience['loginid'] ?? null) ===
      realStackPositiveId($account['loginid']) &&
    realStackPositiveId($experience['userid'] ?? null) === realStackPositiveId($account['userid']);
}

function realStackSkillListMatchesAccount(mixed $row, mixed $account, int $id): bool
{
  return is_array($row) &&
    is_array($account) &&
    realStackPositiveId($row['id'] ?? null) === $id &&
    realStackPositiveId($row['userid'] ?? null) !== null &&
    realStackPositiveId($row['userid']) === realStackPositiveId($account['userid'] ?? null) &&
    ($row['category'] ?? null) === 'other' &&
    array_key_exists('title', $row) &&
    $row['title'] === null;
}

function realStackEducationFileMatchesAccount(
  mixed $row,
  mixed $account,
  int $entryId,
  int $fileId,
  string $marker,
): bool {
  return is_array($row) &&
    is_array($account) &&
    realStackPositiveId($row['id'] ?? null) === $fileId &&
    realStackPositiveId($row['userid'] ?? null) !== null &&
    realStackPositiveId($row['userid']) === realStackPositiveId($account['userid'] ?? null) &&
    realStackPositiveId($row['education_id'] ?? null) === $entryId &&
    array_key_exists('experience_id', $row) &&
    $row['experience_id'] === null &&
    ($row['file_name'] ?? null) === $marker . '.pdf';
}

function realStackSkillItemMatchesAccount(mixed $row, mixed $account, int $id, string $marker): bool
{
  return is_array($row) &&
    is_array($account) &&
    realStackPositiveId($row['id'] ?? null) === $id &&
    realStackPositiveId($row['userid'] ?? null) !== null &&
    realStackPositiveId($row['userid']) === realStackPositiveId($account['userid'] ?? null) &&
    realStackPositiveId($row['list_userid'] ?? null) ===
      realStackPositiveId($account['userid'] ?? null) &&
    ($row['name'] ?? null) === $marker &&
    ($row['category'] ?? null) === 'other' &&
    array_key_exists('title', $row) &&
    $row['title'] === null;
}

/** Callback-injected collision check; no database required by its unit tests. */
function assertRealStackRegistrationAvailable(
  callable $loginExists,
  callable $emailExists,
  string $login,
  string $email,
): void {
  if ($loginExists($login) === true) {
    throw new RuntimeException('Test login already exists');
  }
  if ($emailExists($email) === true) {
    throw new RuntimeException('Test email already exists');
  }
}

/** CORS preflight is unauthenticated by design and never reaches the application. */
function assertRealStackPreflightAllowed(
  string $origin,
  string $method,
  string $path,
  string $headers,
): void {
  if ($origin !== 'http://127.0.0.1:43177') {
    throw new RuntimeException('Unexpected preflight origin');
  }
  $allowed = match ($method) {
    'GET' => in_array(
      $path,
      [
        '/me',
        '/meanrede',
        '/me/education',
        '/me/experience',
        '/me/skill-lists',
        '/me/skill-level-preferences',
      ],
      true,
    ) ||
      preg_match(
        '#^/me/(?:experience/[1-9][0-9]*/files|skill-lists/[1-9][0-9]*/items)$#D',
        $path,
      ) === 1,
    'POST' => in_array($path, ['/login', '/me/experience', '/me/skill-lists'], true) ||
      preg_match('#^/me/skill-lists/[1-9][0-9]*/items/batch$#D', $path) === 1,
    'PUT' => $path === '/me/keywords',
    'DELETE' => preg_match('#^/me/(?:experience|education|skill-items)/[1-9][0-9]*$#D', $path) ===
      1,
    default => false,
  };
  foreach (array_filter(array_map('trim', explode(',', strtolower($headers)))) as $header) {
    if (
      !in_array($header, ['content-type', 'x-expected-login-id', 'x-expected-session-id'], true)
    ) {
      throw new RuntimeException('Unexpected preflight header');
    }
  }
  if (!$allowed) {
    throw new RuntimeException('Unexpected preflight route');
  }
}

/** Narrow method/path allowlist, including hostile HEAD/OPTIONS rejection. */
function assertRealStackRouteAllowed(
  string $method,
  string $path,
  bool $runAccount,
  bool $runEducation,
  bool $runExperience = false,
  bool $runSkillList = false,
  bool $runSkillItem = false,
): void {
  if ($method === 'GET') {
    if (
      $runAccount &&
      (in_array(
        $path,
        [
          '/me',
          '/meanrede',
          '/me/education',
          '/me/experience',
          '/__real_stack_experience_check',
          '/__real_stack_education_check',
          '/__real_stack_skill_check',
          '/__real_stack_keyword_check',
          '/me/skill-lists',
          '/me/skill-level-preferences',
        ],
        true,
      ) ||
        (preg_match('#^/me/education/[1-9][0-9]*/files(?:/[1-9][0-9]*)?$#D', $path) === 1 &&
          $runEducation) ||
        (preg_match('#^/me/experience/[1-9][0-9]*/files$#D', $path) === 1 && $runExperience) ||
        (preg_match('#^/me/skill-lists/[1-9][0-9]*/items$#D', $path) === 1 && $runSkillList))
    ) {
      return;
    }
    throw new RuntimeException('Read route not permitted by harness');
  }
  if ($method === 'POST' && in_array($path, ['/createOrUpdateUser', '/login'], true)) {
    return;
  }
  if ($method === 'PUT' && $runAccount && $path === '/me/keywords') {
    return;
  }
  if ($method === 'POST' && $runAccount && $path === '/me/education' && !$runEducation) {
    return;
  }
  if ($method === 'POST' && $runAccount && $path === '/me/experience') {
    return;
  }
  if ($method === 'POST' && $runAccount && $path === '/me/skill-lists') {
    return;
  }
  if (
    $method === 'POST' &&
    $runAccount &&
    $runSkillList &&
    preg_match('#^/me/skill-lists/[1-9][0-9]*/items/batch$#D', $path) === 1
  ) {
    return;
  }
  if (
    $method === 'DELETE' &&
    $runAccount &&
    $runSkillItem &&
    preg_match('#^/me/skill-items/[1-9][0-9]*$#D', $path) === 1
  ) {
    return;
  }
  if (
    $method === 'DELETE' &&
    $runAccount &&
    $runExperience &&
    preg_match('#^/me/experience/[1-9][0-9]*$#D', $path) === 1
  ) {
    return;
  }
  if (
    $method === 'DELETE' &&
    $runAccount &&
    $runEducation &&
    preg_match('#^/me/education/[1-9][0-9]*$#D', $path) === 1
  ) {
    return;
  }
  if (
    $method === 'POST' &&
    $runAccount &&
    $runEducation &&
    preg_match('#^/me/education/[1-9][0-9]*/files$#D', $path) === 1
  ) {
    return;
  }
  throw new RuntimeException('Method or path not permitted by harness');
}

/** Return safe diagnostics without exposing exception messages, tokens or SQL. */
function realStackGuardDiagnostic(
  Throwable $error,
  string $method,
  string $path,
  int $status = 503,
): string {
  return sprintf(
    'real-stack guard rejected status=%d method=%s path=%s exception=%s',
    $status,
    preg_replace('/[^A-Z]/', '', strtoupper($method)),
    preg_match('#^/[A-Za-z0-9_/-]*$#D', $path) === 1 ? $path : '[invalid-path]',
    get_class($error),
  );
}
