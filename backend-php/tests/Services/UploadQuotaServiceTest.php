<?php
use PHPUnit\Framework\TestCase;
use App\Services\UploadQuotaService;
use App\Services\UploadException;

/**
 * S-07: Upload-Quota (50 MB je Nutzer, ADR-1).
 * Quellen sind injected Callables – kein DB-Zugriff, dadurch ohne Schema testbar.
 */
class UploadQuotaServiceTest extends TestCase
{
  public function testEmptySourcesMeansZeroUsed(): void
  {
    $service = new UploadQuotaService();

    $this->assertSame(0, $service->getUsedBytes(1));
    $this->assertSame(UploadQuotaService::QUOTA_BYTES, $service->remainingBytes(1));
  }

  public function testFitsWhenEmptyAndIncomingIsSmall(): void
  {
    $service = new UploadQuotaService();

    $service->assertFits(1, 1024);

    $this->addToAssertionCount(1);
  }

  public function testFitsWithinQuotaWithExistingUsage(): void
  {
    $used = 10 * 1024 * 1024;
    $service = new UploadQuotaService([fn(int $loginid): int => $used]);

    $service->assertFits(7, 10 * 1024 * 1024);

    $this->assertSame($used, $service->getUsedBytes(7));
    $this->assertSame(UploadQuotaService::QUOTA_BYTES - $used, $service->remainingBytes(7));
  }

  public function testFitsExactlyOnBoundary(): void
  {
    $service = new UploadQuotaService([
      fn(int $loginid): int => UploadQuotaService::QUOTA_BYTES - 100,
    ]);

    $service->assertFits(1, 100);

    $this->addToAssertionCount(1);
  }

  public function testExceedingQuotaByOneByteIsRejected(): void
  {
    $service = new UploadQuotaService([
      fn(int $loginid): int => UploadQuotaService::QUOTA_BYTES - 100,
    ]);

    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.quotaExceeded');

    $service->assertFits(1, 101);
  }

  public function testIncomingAloneExceedingQuotaIsRejected(): void
  {
    $service = new UploadQuotaService();

    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.quotaExceeded');

    $service->assertFits(1, UploadQuotaService::QUOTA_BYTES + 1);
  }

  public function testMultipleSourcesAreSummed(): void
  {
    $service = new UploadQuotaService([
      fn(int $loginid): int => 20 * 1024 * 1024,
      fn(int $loginid): int => 30 * 1024 * 1024,
    ]);

    $this->assertSame(50 * 1024 * 1024, $service->getUsedBytes(1));
    $this->assertSame(0, $service->remainingBytes(1));
  }

  public function testSummedSourcesRejectIncomingFile(): void
  {
    $service = new UploadQuotaService([
      fn(int $loginid): int => 20 * 1024 * 1024,
      fn(int $loginid): int => 30 * 1024 * 1024 - 10,
    ]);

    $this->expectException(UploadException::class);
    $this->expectExceptionMessage('backend.error.validation.quotaExceeded');

    $service->assertFits(1, 11);
  }

  public function testQuotaErrorKeyIsExposedAsI18nKey(): void
  {
    $service = new UploadQuotaService([fn(int $loginid): int => UploadQuotaService::QUOTA_BYTES]);

    try {
      $service->assertFits(1, 1);
      $this->fail('UploadException expected');
    } catch (UploadException $e) {
      $this->assertSame('backend.error.validation.quotaExceeded', $e->getErrorKey());
    }
  }

  public function testNegativeIncomingBytesAreRejected(): void
  {
    $service = new UploadQuotaService();

    $this->expectException(InvalidArgumentException::class);

    $service->assertFits(1, -1);
  }
}
