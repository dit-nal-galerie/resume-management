<?php
use PHPUnit\Framework\TestCase;
use App\Services\FileStorageService;
use App\Services\UploadException;

/**
 * S-07: Upload-Sicherheit – finfo-MIME-Allowlist, Endungsprüfung, 5 MB-Limit,
 * Zufallsname (BLOB-ready, ADR-1). Negative Fälle sind das Kriterium.
 */
class FileStorageServiceTest extends TestCase
{
  private FileStorageService $service;

  protected function setUp(): void
  {
    $this->service = new FileStorageService();
  }

  /** Minimaler 1×1-PNG (67 Bytes). */
  private function pngBytes(): string
  {
    $bytes = hex2bin(
      '89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C489' .
        '0000000D49444154789C6360000000020001E221BC330000000049454E44AE426082',
    );
    $this->assertIsString($bytes);

    return $bytes;
  }

  /** Minimaler JPEG (SOI + JFIF-APP0 + EOI). */
  private function jpegBytes(): string
  {
    return "\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xFF\xD9";
  }

  /** Kleiner, gültiger PDF. */
  private function pdfBytes(): string
  {
    return "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
  }

  public function testValidPngIsPreparedForBlob(): void
  {
    $content = $this->pngBytes();

    $result = $this->service->prepare('foto.png', 'image/png', $content);

    $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\.png$/', $result['name']);
    $this->assertSame('foto.png', $this->service->safeDisplayName('foto.png', $result['mime']));
    $this->assertSame('image/png', $result['mime']);
    $this->assertSame(strlen($content), $result['size']);
    $this->assertSame($content, $result['content']);
  }

  public function testValidPdfIsPreparedForBlob(): void
  {
    $content = $this->pdfBytes();

    $result = $this->service->prepare('lebenslauf.pdf', 'application/pdf', $content);

    $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\.pdf$/', $result['name']);
    $this->assertSame('application/pdf', $result['mime']);
    $this->assertSame(strlen($content), $result['size']);
  }

  public function testJpegExtensionsAreAcceptedAndUseCanonicalName(): void
  {
    $content = $this->jpegBytes();
    foreach (['foto.jpg', 'foto.jpeg', 'foto.JPEG'] as $name) {
      $result = $this->service->prepareImage($name, 'image/jpeg', $content);

      $this->assertSame('image/jpeg', $result['mime']);
      $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\.jpg$/', $result['name']);
      $this->assertSame($content, $result['content']);
    }
  }

  public function testPngContentWithJpegExtensionIsRejected(): void
  {
    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.extensionMismatch');

    $this->service->prepareImage('foto.jpeg', 'image/jpeg', $this->pngBytes());
  }

  public function testJpegContentWithPngExtensionIsRejected(): void
  {
    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.extensionMismatch');

    $this->service->prepareImage('foto.png', 'image/png', $this->jpegBytes());
  }

  public function testPhpCodeDeclaredAsJpegIsRejected(): void
  {
    $phpCode = "<?php echo 'pwned';";

    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.invalidFileType');

    // Der klassische Bypass: Endung/Content-Type lügen, finfo erkennt text/x-php.
    $this->service->prepare('payload.php', 'image/jpeg', $phpCode);
  }

  public function testJpegContentWithPhpExtensionIsRejected(): void
  {
    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.extensionMismatch');

    $this->service->prepare('foto.php', 'image/jpeg', $this->jpegBytes());
  }

  public function testPdfContentWithPngNameIsRejected(): void
  {
    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.extensionMismatch');

    $this->service->prepare('foto.png', 'application/pdf', $this->pdfBytes());
  }

  public function testOversizedFileIsRejected(): void
  {
    $content =
      $this->pngBytes() .
      str_repeat('A', FileStorageService::MAX_FILE_SIZE + 1 - strlen($this->pngBytes()));

    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.fileTooLarge');

    $this->service->prepare('riesig.png', 'image/png', $content);
  }

  public function testExactlyMaxSizeIsAccepted(): void
  {
    $content =
      $this->pngBytes() .
      str_repeat('A', FileStorageService::MAX_FILE_SIZE - strlen($this->pngBytes()));

    $result = $this->service->prepare('grenzfall.png', 'image/png', $content);

    $this->assertSame(FileStorageService::MAX_FILE_SIZE, $result['size']);
  }

  public function testRandomNamesDifferBetweenCalls(): void
  {
    $first = $this->service->prepare('a.png', 'image/png', $this->pngBytes());
    $second = $this->service->prepare('a.png', 'image/png', $this->pngBytes());

    $this->assertNotSame($first['name'], $second['name']);
  }

  public function testDisplayNameSanitizesPathAndHeaderCharactersWithoutChangingRandomStorageName(): void
  {
    $result = $this->service->prepare(
      '../../Lebenslauf "final".pdf',
      'application/pdf',
      $this->pdfBytes(),
    );

    $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\.pdf$/', $result['name']);
    $this->assertSame(
      'Lebenslauf final.pdf',
      $this->service->safeDisplayName('../../Lebenslauf "final".pdf', $result['mime']),
    );
    $this->assertSame($this->pdfBytes(), $result['content']);
  }

  public function testErrorKeyIsExposedAsI18nKey(): void
  {
    try {
      $this->service->prepare('payload.php', 'image/jpeg', '<?php echo 1;');
      $this->fail('UploadException expected');
    } catch (UploadException $e) {
      $this->assertSame('backend.error.validation.invalidFileType', $e->getErrorKey());
    }
  }
}
