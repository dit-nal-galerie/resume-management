<?php
namespace Tests\Services;

use App\Services\CareerEntryFileService;
use App\Services\FileStorageService;
use PDO;
use PDOException;
use PHPUnit\Framework\TestCase;

class CareerDocumentQuotaRegressionTest extends TestCase
{
  public function testSqliteUploadSucceedsWithoutDocumentsTable(): void
  {
    $db = new PDO('sqlite::memory:');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->exec('PRAGMA foreign_keys = ON');
    $db->exec(file_get_contents(__DIR__ . '/../schema.sql'));
    $db->exec('INSERT INTO users (userid, loginid) VALUES (1, 1)');
    $db->exec(
      "INSERT INTO user_education (userid, start_date, institution, field_of_study, qualification) VALUES (1, '2020-01-01', 'School', 'Math', 'Degree')",
    );
    $entry = (int) $db->lastInsertId();
    $service = new CareerEntryFileService($db, new FileStorageService());
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
    $file = $service->add('education', 1, $entry, 'proof.png', 'image/png', $png);
    self::assertSame($png, $service->get('education', 1, $entry, $file['id'])['content']);
  }

  private function runSum(string $driver, array $info, bool $optional = true): int
  {
    $error = new PDOException('database error');
    $error->errorInfo = $info;
    $db = $this->createMock(PDO::class);
    $db->method('prepare')->willThrowException($error);
    $db->method('getAttribute')->willReturn($driver);
    $service = new CareerEntryFileService($db, new FileStorageService());
    $method = new \ReflectionMethod($service, 'sum');
    return $method->invoke($service, 'SELECT content FROM documents', 1, $optional);
  }

  public function testMysqlMissingDocumentsCountsAsZero(): void
  {
    self::assertSame(
      0,
      $this->runSum('mysql', ['42S02', 1146, "Table 'work.documents' doesn't exist"]),
    );
  }

  public function testSqliteMissingDocumentsCountsAsZero(): void
  {
    self::assertSame(0, $this->runSum('sqlite', ['HY000', 1, 'no such table: documents']));
  }

  public function testOtherErrorsAreNeverSuppressed(): void
  {
    $cases = [
      ['mysql', ['42S02', 1146, "Table 'work.users' doesn't exist"], true],
      ['mysql', ['HY000', 1146, "Table 'work.documents' doesn't exist"], true],
      ['mysql', ['42S02', 1054, "Table 'work.documents' doesn't exist"], true],
      ['mysql', ['42000', 1142, 'SELECT command denied'], true],
      ['sqlite', ['HY000', 1, 'no such table: users'], true],
      ['sqlite', ['HY000', 1, 'no such column: content'], true],
      ['mysql', ['42S02', 1146, "Table 'work.documents' doesn't exist"], false],
    ];
    foreach ($cases as [$driver, $info, $optional]) {
      try {
        $this->runSum($driver, $info, $optional);
        self::fail('Unexpectedly suppressed database error');
      } catch (PDOException $error) {
        self::assertSame($info, $error->errorInfo);
      }
    }
  }
}
