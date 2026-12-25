<?php
declare(strict_types=1);

use App\Config\DB;
use PHPUnit\Framework\TestCase;

final class DatabaseCharsetTest extends TestCase
{
  public function testConnectionDsnUsesUtf8mb4(): void
  {
    $dsn = DB::dsn(['DB_HOST' => 'localhost', 'DB_PORT' => '3306', 'DB_NAME' => 'test']);
    self::assertSame('mysql:host=localhost;port=3306;dbname=test;charset=utf8mb4', $dsn);
  }
}
