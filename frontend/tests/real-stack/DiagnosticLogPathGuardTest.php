<?php
declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/diagnosticLogPathGuard.php';

final class DiagnosticLogPathGuardTest extends TestCase
{
  private string $tempDirectory;
  private string $runDirectory;

  protected function setUp(): void
  {
    $this->tempDirectory = sys_get_temp_dir();
    $this->runDirectory =
      $this->tempDirectory .
      DIRECTORY_SEPARATOR .
      'opencode-real-stack-' .
      bin2hex(random_bytes(8));
    self::assertTrue(mkdir($this->runDirectory));
    self::assertTrue(
      file_put_contents($this->runDirectory . DIRECTORY_SEPARATOR . 'diagnostic.log', '') !== false,
    );
  }

  protected function tearDown(): void
  {
    @unlink($this->runDirectory . DIRECTORY_SEPARATOR . 'diagnostic.log');
    @unlink($this->runDirectory . DIRECTORY_SEPARATOR . 'outside.log');
    @unlink($this->runDirectory . DIRECTORY_SEPARATOR . 'link.log');
    @rmdir($this->runDirectory);
  }

  public function testAllowsActualRunDiagnosticLogPath(): void
  {
    self::assertTrue(
      realStackDiagnosticLogIsAllowed(
        $this->runDirectory . DIRECTORY_SEPARATOR . 'diagnostic.log',
        realpath($this->tempDirectory),
      ),
    );
  }

  public function testRejectsMalformedTraversalAndWrongPaths(): void
  {
    self::assertFalse(realStackDiagnosticLogIsAllowed(null, realpath($this->tempDirectory)));
    self::assertFalse(realStackDiagnosticLogIsAllowed('', realpath($this->tempDirectory)));
    self::assertFalse(
      realStackDiagnosticLogIsAllowed(
        $this->runDirectory . DIRECTORY_SEPARATOR . '..' . DIRECTORY_SEPARATOR . 'diagnostic.log',
        realpath($this->tempDirectory),
      ),
    );
    self::assertFalse(
      realStackDiagnosticLogIsAllowed(
        $this->runDirectory . DIRECTORY_SEPARATOR . 'outside.log',
        realpath($this->tempDirectory),
      ),
    );
    self::assertFalse(
      realStackDiagnosticLogIsAllowed(
        $this->runDirectory . DIRECTORY_SEPARATOR . 'diagnostic.log',
        false,
      ),
    );
  }

  public function testRejectsSymlinkToFileOutsideRunDirectory(): void
  {
    $outside = $this->runDirectory . DIRECTORY_SEPARATOR . 'outside.log';
    self::assertTrue(file_put_contents($outside, '') !== false);
    $link = $this->runDirectory . DIRECTORY_SEPARATOR . 'diagnostic.log';
    unlink($link);
    if (!@symlink($outside, $link)) {
      self::markTestSkipped('Symlinks are unavailable on this platform.');
    }

    self::assertFalse(realStackDiagnosticLogIsAllowed($link, realpath($this->tempDirectory)));
  }
}
