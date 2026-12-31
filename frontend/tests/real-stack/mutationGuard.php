<?php
declare(strict_types=1);

/**
 * Pure harness policy. The router separately proves JWT/account/record identity
 * against the target DB before passing the two ownership booleans here.
 */
function assertRealStackMutationAllowed(
  string $method,
  string $path,
  mixed $body,
  string $marker,
  string $login,
  string $email,
  string $password,
  bool $runAccount,
  bool $runEducation,
  mixed $uploadName,
): void {
  if ($method === 'POST' && $path === '/createOrUpdateUser') {
    $keys = ['isNew', 'loginname', 'password', 'password2', 'email', 'name', 'anrede'];
    if (
      !is_array($body) ||
      array_diff(array_keys($body), $keys) !== [] ||
      array_diff($keys, array_keys($body)) !== [] ||
      $body['isNew'] !== true ||
      $body['loginname'] !== $login ||
      $body['password'] !== $password ||
      $body['password2'] !== $password ||
      $body['email'] !== $email ||
      $body['name'] !== $marker ||
      $body['anrede'] !== 1
    ) {
      throw new RuntimeException('Registration is outside this test run');
    }
    return;
  }
  if ($method === 'POST' && $path === '/login') {
    if (
      !is_array($body) ||
      array_diff(array_keys($body), ['loginname', 'password']) !== [] ||
      array_diff(['loginname', 'password'], array_keys($body)) !== [] ||
      $body['loginname'] !== $login ||
      $body['password'] !== $password
    ) {
      throw new RuntimeException('Login is outside this test run');
    }
    return;
  }
  if (!$runAccount) {
    throw new RuntimeException('JWT does not identify this test run account');
  }
  if ($method === 'POST' && $path === '/me/education') {
    $keys = [
      'category',
      'institution',
      'field_of_study',
      'qualification',
      'start_date',
      'end_date',
    ];
    if (
      !is_array($body) ||
      array_diff(array_keys($body), $keys) !== [] ||
      array_diff($keys, array_keys($body)) !== [] ||
      $body['category'] !== 'Schule' ||
      $body['institution'] !== $marker ||
      $body['field_of_study'] !== 'real-stack' ||
      $body['qualification'] !== 'real-stack' ||
      $body['start_date'] !== '2020-01-01' ||
      $body['end_date'] !== null ||
      $runEducation
    ) {
      throw new RuntimeException('Education mutation is outside this test run');
    }
    return;
  }
  if (
    $method === 'POST' &&
    preg_match('#^/me/education/([1-9][0-9]*)/files$#D', $path) === 1 &&
    $runEducation &&
    $uploadName === $marker . '.pdf'
  ) {
    return;
  }
  throw new RuntimeException('Mutation not permitted by harness');
}
