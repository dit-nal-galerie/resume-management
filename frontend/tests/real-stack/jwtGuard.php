<?php
declare(strict_types=1);

/**
 * Return the application's effective JWT secret without exposing it.
 * The application reads $_ENV after public/index.php has loaded dotenv.
 */
function realStackJwtSecret(array $environment): string
{
  $secret = $environment['JWT_SECRET'] ?? null;
  if (!is_string($secret) || $secret === '') {
    throw new RuntimeException('JWT signing configuration unavailable');
  }

  return $secret;
}
