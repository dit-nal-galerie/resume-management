<?php

declare(strict_types=1);

namespace App\Services;

/**
 * S-06: neutrale Payload-Validierung ohne Seiteneffekte.
 *
 * Statisches, reines Prüfen – wer validiert hat, entscheidet selbst über
 * Statuscode und i18n-Key der Antwort (dünne Controller/Services).
 * Keys, die dabei typischerweise entstehen:
 * - backend.error.validation.missingRequiredFields
 * - backend.error.validation.missingFields
 */
final class ValidationService
{
  /**
   * True, wenn jedes Feld existiert und weder null noch '' ist.
   *
   * @param array<string, mixed> $data
   * @param list<string> $fields
   */
  public static function requireFields(array $data, array $fields): bool
  {
    foreach ($fields as $field) {
      if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
        return false;
      }
    }

    return true;
  }

  public static function isNonEmptyString(mixed $value): bool
  {
    return is_string($value) && trim($value) !== '';
  }

  public static function isPositiveInt(mixed $value): bool
  {
    return is_int($value) && $value > 0;
  }

  public static function maxLength(string $value, int $max): bool
  {
    return mb_strlen($value) <= $max;
  }
}
