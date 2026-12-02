<?php
namespace App\Tests\Unit;

use App\Config\DB;
use PDO;
use PHPUnit\Framework\TestCase;

class DBSslOptionsTest extends TestCase
{
  private bool $hadCa;
  private ?string $oldCa;

  protected function setUp(): void
  {
    $value = getenv('DB_SSL_CA');
    $this->hadCa = $value !== false;
    $this->oldCa = $this->hadCa ? $value : null;
    $this->clearCa();
  }

  protected function tearDown(): void
  {
    if ($this->hadCa) {
      $this->setCa($this->oldCa);
    } else {
      $this->clearCa();
    }
  }

  public function testNoSslOptionsWhenEnvMissing(): void
  {
    $this->assertSame([], DB::sslOptions());
  }

  public function testEmptyEnvIsIgnored(): void
  {
    $this->setCa('');
    $this->assertSame([], DB::sslOptions());
  }

  public function testSslCaIsPassedToPdo(): void
  {
    $this->setCa('/etc/ssl/certs/isrgrootx1.pem');
    $options = DB::sslOptions();

    $this->assertArrayHasKey(PDO::MYSQL_ATTR_SSL_CA, $options);
    $this->assertSame(
      '/etc/ssl/certs/isrgrootx1.pem',
      $options[PDO::MYSQL_ATTR_SSL_CA],
    );
  }

  private function setCa(?string $value): void
  {
    putenv($value === null ? 'DB_SSL_CA' : 'DB_SSL_CA=' . $value);
    $_ENV['DB_SSL_CA'] = $value;
  }

  private function clearCa(): void
  {
    putenv('DB_SSL_CA');
    unset($_ENV['DB_SSL_CA'], $_SERVER['DB_SSL_CA']);
  }
}
