<?php
namespace App\Services;

/**
 * Speicherquoten-Logik für Uploads (S-07, ADR-1: 50 MB je Nutzer).
 *
 * Eine Verantwortung: rechnet belegte + eingehende Bytes gegen die Quota ab.
 * Kein MIME-/Dateicheck (gehört zu FileStorageService) und kein DB-Zugriff –
 * belegte Bytes liefern eingebaute Quellen (Callables), die H-07 (users.photo)
 * und H-11 (documents.content) registrieren.
 */
class UploadQuotaService
{
  /** 50 MB je Nutzer (ADR-1). */
  public const QUOTA_BYTES = 50 * 1024 * 1024;

  /** @var list<callable(int): int> Quellen für belegte Bytes je loginid */
  private array $sources;

  /** @param list<callable(int): int> $sources Quellen, Standard: keine (0 Bytes) */
  public function __construct(array $sources = [])
  {
    $this->sources = $sources;
  }

  /** Summe aller registrierten Quellen für den Nutzer. */
  public function getUsedBytes(int $loginid): int
  {
    $sum = 0;

    foreach ($this->sources as $source) {
      $sum += (int) $source($loginid);
    }

    return $sum;
  }

  /** Verbleibende Bytes (nie negativ). */
  public function remainingBytes(int $loginid): int
  {
    return max(0, self::QUOTA_BYTES - $this->getUsedBytes($loginid));
  }

  /**
   * Prüft, ob eine eingehende Datei noch in die Quota passt.
   *
   * @throws UploadException mit backend.error.validation.quotaExceeded
   */
  public function assertFits(int $loginid, int $incomingBytes): void
  {
    if ($incomingBytes < 0) {
      throw new \InvalidArgumentException('incomingBytes must be >= 0');
    }

    if (
      $incomingBytes > self::QUOTA_BYTES ||
      $this->getUsedBytes($loginid) + $incomingBytes > self::QUOTA_BYTES
    ) {
      throw new UploadException('backend.error.validation.quotaExceeded');
    }
  }
}
