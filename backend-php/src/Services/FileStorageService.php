<?php
namespace App\Services;

/**
 * Validiert und bereitet Datei-Bytes für die BLOB-Speicherung vor (S-07, ADR-1).
 *
 * Eine Verantwortung: Aus rohen Upload-Bytes ein sicheres, DB-taugliches
 * Array machen (Zufallsname, echtes MIME, Größenlimit). Kein DB-Zugriff,
 * keine HTTP-Response – das übernehmen H-07/H-11.
 */
class FileStorageService
{
  /** 5 MB je Datei (ADR-1). */
  public const MAX_FILE_SIZE = 5 * 1024 * 1024;

  /**
   * Allowlist MIME-Typ → Standard-Erweiterung.
   * Nicht gelistete Typen (z.B. text/x-php) werden abgelehnt.
   */
  public const MIME_ALLOWLIST = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'application/pdf' => 'pdf',
  ];

  /**
   * Prüft Dateiinhalt und -name und liefert BLOB-ready Daten:
   * ['name' => '<32 hex>.<ext>', 'mime' => ..., 'size' => ..., 'content' => ...].
   *
   * Die deklarierte MIME-Angabe (HTTP-Header) ist nur Zusatzinfo –
   * den echten Typ bestimmt finfo aus den Bytes (MIME-Bypass-Schutz).
   *
   * @throws UploadException bei ungültigem Typ, falscher Endung oder Größe
   */
  public function prepare(string $originalName, string $declaredMime, string $content): array
  {
    // Größe zuerst: großer Schrott soll fileTooLarge melden, nicht erst
    // nach der Analyse großer Bytes-Puffer.
    if (strlen($content) > self::MAX_FILE_SIZE) {
      throw new UploadException('backend.error.validation.fileTooLarge');
    }

    $realMime = $this->detectMime($content);

    if (!isset(self::MIME_ALLOWLIST[$realMime])) {
      throw new UploadException('backend.error.validation.invalidFileType');
    }

    $ext = self::MIME_ALLOWLIST[$realMime];
    $nameExt = strtolower((string) pathinfo($originalName, PATHINFO_EXTENSION));

    if ($nameExt !== $ext && !($realMime === 'image/jpeg' && $nameExt === 'jpeg')) {
      throw new UploadException('backend.error.validation.extensionMismatch');
    }

    return [
      'name' => bin2hex(random_bytes(16)) . '.' . $ext,
      'mime' => $realMime,
      'size' => strlen($content),
      'content' => $content,
    ];
  }

  /** @throws UploadException */
  public function prepareImage(string $originalName, string $declaredMime, string $content): array
  {
    $file = $this->prepare($originalName, $declaredMime, $content);
    if ($file['mime'] === 'application/pdf') {
      throw new UploadException('backend.error.validation.invalidFileType');
    }

    return $file;
  }

  /** Echten MIME aus den Bytes bestimmen (finfo, Inhalt entscheidet). */
  private function detectMime(string $content): string
  {
    $finfo = finfo_open(FILEINFO_MIME_TYPE);

    if ($finfo === false) {
      throw new UploadException('backend.error.validation.invalidFileType');
    }

    try {
      $mime = finfo_buffer($finfo, $content);
    } finally {
      finfo_close($finfo);
    }

    if (!is_string($mime) || $mime === '') {
      throw new UploadException('backend.error.validation.invalidFileType');
    }

    return $mime;
  }
}
