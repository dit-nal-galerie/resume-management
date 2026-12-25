<?php
declare(strict_types=1);

use App\Config\DB;
use PHPUnit\Framework\TestCase;

/**
 * Opt-in only: set BIO_MYSQL_TEST_HOST, BIO_MYSQL_TEST_PORT, BIO_MYSQL_TEST_DATABASE,
 * BIO_MYSQL_TEST_USER and BIO_MYSQL_TEST_PASSWORD to an isolated test database.
 * Creates connection-local temporary tables only; never runs application migrations.
 */
final class BiographyMysqlCharsetTest extends TestCase
{
  public function testUtf8mb4ConnectionAndBiographyTextRoundTrip(): void
  {
    $host = getenv('BIO_MYSQL_TEST_HOST');
    $database = getenv('BIO_MYSQL_TEST_DATABASE');
    $user = getenv('BIO_MYSQL_TEST_USER');
    $password = getenv('BIO_MYSQL_TEST_PASSWORD');
    if (!$host || !$database || !$user || $password === false) {
      self::markTestSkipped('Isolated MySQL test database not explicitly configured');
    }
    $pdo = new PDO(
      DB::dsn([
        'DB_HOST' => $host,
        'DB_PORT' => getenv('BIO_MYSQL_TEST_PORT') ?: '3306',
        'DB_NAME' => $database,
      ]),
      $user,
      $password,
      [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION],
    );
    self::assertSame('utf8mb4', $pdo->query('SELECT @@character_set_connection')->fetchColumn());
    $pdo->exec(
      'CREATE TEMPORARY TABLE biography_charset_test (institution VARCHAR(255) CHARACTER SET utf8mb4, responsibilities TEXT CHARACTER SET utf8mb4)',
    );
    $institution = str_repeat('🎓', 255);
    $responsibilities = 'Work 🚀';
    $pdo
      ->prepare('INSERT INTO biography_charset_test VALUES (?, ?)')
      ->execute([$institution, $responsibilities]);
    $row = $pdo
      ->query('SELECT institution, responsibilities FROM biography_charset_test')
      ->fetch(PDO::FETCH_ASSOC);
    self::assertSame($institution, $row['institution']);
    self::assertSame($responsibilities, $row['responsibilities']);
  }
}
