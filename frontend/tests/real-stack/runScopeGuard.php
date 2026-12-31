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

/** Narrow method/path allowlist, including hostile HEAD/OPTIONS rejection. */
function assertRealStackRouteAllowed(
  string $method,
  string $path,
  bool $runAccount,
  bool $runEducation,
): void {
  if ($method === 'GET') {
    if (
      $runAccount &&
      (in_array($path, ['/me', '/me/education'], true) ||
        (preg_match('#^/me/education/[1-9][0-9]*/files(?:/[1-9][0-9]*)?$#D', $path) === 1 &&
          $runEducation))
    ) {
      return;
    }
    throw new RuntimeException('Read route not permitted by harness');
  }
  if ($method === 'POST' && in_array($path, ['/createOrUpdateUser', '/login'], true)) {
    return;
  }
  if ($method === 'POST' && $runAccount && $path === '/me/education' && !$runEducation) {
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
