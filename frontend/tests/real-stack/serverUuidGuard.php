<?php
declare(strict_types=1);

/** Verify the expected instance without including either UUID in an error. */
function assertRealStackServerUuid(mixed $expected, callable $query): void
{
  $pattern = '/\A[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\z/i';
  if (!is_string($expected) || preg_match($pattern, $expected) !== 1) {
    throw new RuntimeException('Invalid real-stack server identity configuration');
  }
  try {
    $actual = $query('SELECT @@server_uuid');
  } catch (Throwable) {
    throw new RuntimeException('Unable to verify real-stack server identity');
  }
  if (
    !is_string($actual) ||
    preg_match($pattern, $actual) !== 1 ||
    strtolower($expected) !== strtolower($actual)
  ) {
    throw new RuntimeException('Unexpected real-stack server identity');
  }
}
