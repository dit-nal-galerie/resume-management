<?php
namespace App\Services;

/**
 * Leichte Exception für Upload-Fehler (S-07).
 *
 * Transportiert einen i18n-Keys statt eines Textes – das Frontend
 * übersetzt backend.error.* selbst (siehe translation.json).
 */
class UploadException extends \RuntimeException
{
  public function __construct(private string $errorKey, string $message = '')
  {
    parent::__construct($message !== '' ? $message : $errorKey);
  }

  /** i18n-Key, z.B. backend.error.validation.invalidFileType */
  public function getErrorKey(): string
  {
    return $this->errorKey;
  }
}
