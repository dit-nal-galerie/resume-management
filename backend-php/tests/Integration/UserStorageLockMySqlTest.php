<?php

use App\Services\UploadQuotaService;
use App\Services\CareerEntryFileService;
use App\Services\FileStorageService;
use App\Services\UserStorageLock;
use AppTests\Support\MySqlLockTestGuard;
use PHPUnit\Framework\TestCase;

/**
 * Opt-in, real InnoDB concurrency coverage for the per-user quota protocol.
 *
 * Opt-in via MYSQL_LOCK_TEST=1. Uses PHPUnit's existing DB_* connection and
 * the isolated CI database; inserts/deletes only its own auth/profile rows and
 * creates only a guarded temporary documents fixture to exercise production
 * PhotoService SQL (the current install schema does not define documents).
 */
final class UserStorageLockMySqlTest extends TestCase
{
  private ?PDO $pdo = null;
  private int $userOne;
  private int $userTwo;
  private bool $createdDocumentsTable = false;
  /** @var list<int> */
  private array $insertedAuthIds = [];
  /** @var list<int> */
  private array $insertedProfileIds = [];

  protected function setUp(): void
  {
    if (getenv('MYSQL_LOCK_TEST') !== '1') {
      $this->markTestSkipped('Set MYSQL_LOCK_TEST=1 to enable isolated MySQL lock tests.');
    }

    if (!extension_loaded('pdo_mysql')) {
      self::fail('MYSQL_LOCK_TEST=1 requires the pdo_mysql extension.');
    }

    try {
      $this->pdo = $this->connect();
      (new MySqlLockTestGuard())->assertSafe(
        $this->pdo,
        getenv('DB_DATABASE') ?: null,
        getenv('EXPECTED_MYSQL_SERVER_UUID') ?: null,
      );
      $this->userOne = random_int(1000000000, 1999999999);
      $this->userTwo = $this->userOne + 1;
      $this->assertCanObserveOtherTransactions();
      $documentsExists = (int) $this->pdo
        ->query(
          "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'documents'",
        )
        ->fetchColumn();
      if ($documentsExists !== 0) {
        self::fail(
          'Isolated photo integration test requires documents table not to exist before fixture setup.',
        );
      }
      $this->pdo->exec('CREATE TABLE documents (
        id INT AUTO_INCREMENT PRIMARY KEY,
        loginid INT NOT NULL,
        content MEDIUMBLOB NOT NULL,
        INDEX (loginid),
        CONSTRAINT fk_quota_photo_documents_user FOREIGN KEY (loginid) REFERENCES authentification (id) ON DELETE CASCADE
      ) ENGINE=InnoDB');
      $this->createdDocumentsTable = true;
      $careerTables = (int) $this->pdo
        ->query(
          "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('user_education', 'career_entry_files')",
        )
        ->fetchColumn();
      if ($careerTables !== 2) {
        self::fail(
          'Career quota integration test requires the installed user_education and career_entry_files tables.',
        );
      }
      $auth = $this->pdo->prepare(
        'INSERT INTO authentification (id, loginname, password) VALUES (?, ?, ?)',
      );
      $profile = $this->pdo->prepare(
        'INSERT INTO users (loginid, name, email, anrede, city, street, houseNumber, postalCode) VALUES (?, ?, ?, 1, ?, ?, ?, ?)',
      );
      $exists = $this->pdo->prepare('SELECT COUNT(*) FROM authentification WHERE id IN (?, ?)');
      $exists->execute([$this->userOne, $this->userTwo]);
      if ((int) $exists->fetchColumn() !== 0) {
        self::fail('Could not allocate isolated MySQL test user ids.');
      }
      foreach ([$this->userOne, $this->userTwo] as $id) {
        $auth->execute([$id, 'quota-test-' . $id, 'not-a-real-password']);
        $this->insertedAuthIds[] = $id;
        $profile->execute([
          $id,
          'Quota test',
          'quota-' . $id . '@example.invalid',
          'Test',
          'Teststrasse',
          '1',
          '00000',
        ]);
        $this->insertedProfileIds[] = $id;
      }
    } catch (Throwable $error) {
      $this->dropTables();
      self::fail('MySQL lock test setup failed: ' . $error->getMessage());
    }
  }

  protected function tearDown(): void
  {
    $this->dropTables();
  }

  public function testSecondSameUserOperationWaitsAndRechecksCommittedUsage(): void
  {
    $this->insertDocument($this->userOne, UploadQuotaService::QUOTA_BYTES - 100);
    $first = $this->connect();
    $first->beginTransaction();
    $this->lockUser($first, $this->userOne);
    $holderConnectionId = (int) $first->query('SELECT CONNECTION_ID()')->fetchColumn();

    $resultFile = $this->tempFile();
    $readyFile = $this->tempFile();
    $childPid = $this->spawnPhotoSave($this->userOne, $readyFile, $resultFile);
    try {
      $this->waitForReadyWorker($readyFile, $resultFile, $childPid);
      $this->waitForLockWait(
        (int) file_get_contents($readyFile),
        $holderConnectionId,
        $resultFile,
        $childPid,
      );
      $this->insertDocument($this->userOne, 100);
      $first->commit();
      $this->waitForChild($childPid);
      $result = json_decode((string) file_get_contents($resultFile), true);
      $this->assertSame('rejected', $result['status'] ?? null);
      $this->assertSame(UploadQuotaService::QUOTA_BYTES, $this->documentUsage($this->userOne));
    } finally {
      if ($first->inTransaction()) {
        $first->rollBack();
      }
      $this->cleanupProcess($childPid);
      @unlink($resultFile);
      @unlink($readyFile);
    }
  }

  public function testLockRollbackReleasesRowAndDoesNotPersistMutation(): void
  {
    $lock = new UserStorageLock();
    try {
      $lock->run($this->pdo, $this->userOne, function (): void {
        $this->insertDocument($this->userOne, 12);
        throw new RuntimeException('simulated operation failure');
      });
      self::fail('Expected operation failure');
    } catch (RuntimeException $error) {
      $this->assertSame('simulated operation failure', $error->getMessage());
    }
    $this->assertSame(0, $this->documentUsage($this->userOne));
    $other = $this->connect();
    $lock->run(
      $other,
      $this->userOne,
      fn() => $this->assertSame(1, (int) $other->query('SELECT 1')->fetchColumn()),
    );
  }

  public function testConcurrentCareerUploadRechecksPhotoQuotaAndRollsBackWhenOverLimit(): void
  {
    $this->setPhotoBytes($this->userOne, FileStorageService::MAX_FILE_SIZE);
    $this->insertDocument(
      $this->userOne,
      UploadQuotaService::QUOTA_BYTES - FileStorageService::MAX_FILE_SIZE - 1,
    );
    $entry = $this->insertEducation($this->userOne);
    $first = $this->connect();
    $first->beginTransaction();
    $this->lockUser($first, $this->userOne);
    $holderConnectionId = (int) $first->query('SELECT CONNECTION_ID()')->fetchColumn();

    $resultFile = $this->tempFile();
    $readyFile = $this->tempFile();
    $childPid = $this->spawnCareerAdd($this->userOne, $entry, $readyFile, $resultFile);
    try {
      $this->waitForReadyWorker($readyFile, $resultFile, $childPid);
      $this->waitForLockWait(
        (int) file_get_contents($readyFile),
        $holderConnectionId,
        $resultFile,
        $childPid,
      );
      // Commit photo usage after the child has started its actual service call.
      $this->insertDocument($this->userOne, 1, $first);
      $first->commit();
      $this->waitForChild($childPid);
      $result = json_decode((string) file_get_contents($resultFile), true);
      $this->assertSame('rejected', $result['status'] ?? null);
      $this->assertSame(
        UploadQuotaService::QUOTA_BYTES,
        $this->photoUsage($this->userOne) + $this->documentUsage($this->userOne),
      );
      $this->assertSame(0, $this->careerFileUsage($this->userOne));

      // A direct service attempt over 50 MiB must also roll back and release its lock.
      try {
        (new CareerEntryFileService($this->pdo, new FileStorageService()))->add(
          'education',
          $this->userOne,
          $entry,
          'too-large.pdf',
          'application/pdf',
          "%PDF-1.4\n" . str_repeat('x', 1024),
        );
        self::fail('Expected shared photo quota rejection');
      } catch (\App\Services\UploadException $error) {
        $this->assertSame('backend.error.validation.quotaExceeded', $error->getMessage());
      }
      $this->assertSame(0, $this->careerFileUsage($this->userOne));
      (new UserStorageLock())->run(
        $this->connect(),
        $this->userOne,
        fn() => $this->assertSame(1, (int) $this->pdo->query('SELECT 1')->fetchColumn()),
      );
    } finally {
      if ($first->inTransaction()) {
        $first->rollBack();
      }
      $this->cleanupProcess($childPid);
      @unlink($resultFile);
      @unlink($readyFile);
    }
  }

  public function testDifferentUsersCanProceedWhileFirstUserIsLocked(): void
  {
    $first = $this->connect();
    $first->beginTransaction();
    $this->lockUser($first, $this->userOne);
    $other = $this->connect();
    $lock = new UserStorageLock();
    try {
      $lock->run($other, $this->userTwo, fn() => $this->insertDocument($this->userTwo, 50));
      $this->assertSame(50, $this->documentUsage($this->userTwo));
    } finally {
      $first->rollBack();
    }
  }

  private function connect(): PDO
  {
    return new PDO(
      sprintf(
        'mysql:host=%s;port=%s;dbname=%s',
        getenv('DB_HOST') ?: '127.0.0.1',
        getenv('DB_PORT') ?: '3306',
        getenv('DB_DATABASE'),
      ),
      getenv('DB_USERNAME') ?: null,
      getenv('DB_PASSWORD') ?: null,
      [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 10],
    );
  }

  private function lockUser(PDO $db, int $id): void
  {
    $stmt = $db->prepare('SELECT loginid FROM users WHERE loginid = ? FOR UPDATE');
    $stmt->execute([$id]);
    $this->assertSame($id, (int) $stmt->fetchColumn());
  }

  private function insertDocument(int $id, int $bytes, ?PDO $db = null): void
  {
    $stmt = ($db ?? $this->pdo)->prepare('INSERT INTO documents (loginid, content) VALUES (?, ?)');
    while ($bytes > 0) {
      // Match the application's 5 MiB per-file limit and MEDIUMBLOB schema.
      $chunk = min($bytes, 5 * 1024 * 1024);
      $stmt->bindValue(1, $id, PDO::PARAM_INT);
      $stmt->bindValue(2, str_repeat('x', $chunk), PDO::PARAM_LOB);
      $stmt->execute();
      $bytes -= $chunk;
    }
  }

  private function setPhotoBytes(int $id, int $bytes): void
  {
    $stmt = $this->pdo->prepare('UPDATE users SET photo = ? WHERE loginid = ?');
    $stmt->bindValue(1, str_repeat('x', $bytes), PDO::PARAM_LOB);
    $stmt->bindValue(2, $id, PDO::PARAM_INT);
    $stmt->execute();
  }

  private function photoUsage(int $id): int
  {
    $stmt = $this->pdo->prepare('SELECT COALESCE(LENGTH(photo), 0) FROM users WHERE loginid = ?');
    $stmt->execute([$id]);
    return (int) $stmt->fetchColumn();
  }

  private function careerFileUsage(int $id): int
  {
    $stmt = $this->pdo->prepare(
      'SELECT COALESCE(SUM(file_size), 0) FROM career_entry_files WHERE userid = ?',
    );
    $stmt->execute([$id]);
    return (int) $stmt->fetchColumn();
  }

  private function insertEducation(int $loginid): int
  {
    $stmt = $this->pdo->prepare('SELECT userid FROM users WHERE loginid = ?');
    $stmt->execute([$loginid]);
    $userId = (int) $stmt->fetchColumn();
    $insert = $this->pdo->prepare(
      "INSERT INTO user_education (userid, start_date, institution, field_of_study, qualification) VALUES (?, '2020-01-01', 'Quota test', 'Test', 'Test')",
    );
    $insert->execute([$userId]);
    return (int) $this->pdo->lastInsertId();
  }

  private function spawnCareerAdd(int $loginid, int $entryId, string $ready, string $result): int
  {
    $script = <<<'PHP'
    <?php
    require $argv[1] . '/vendor/autoload.php';
    use App\Services\CareerEntryFileService;
    use App\Services\FileStorageService;
    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s', getenv('DB_HOST') ?: '127.0.0.1', getenv('DB_PORT') ?: '3306', getenv('DB_DATABASE'));
    $db = new PDO($dsn, getenv('DB_USERNAME') ?: null, getenv('DB_PASSWORD') ?: null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    file_put_contents($argv[4], (string)$db->query('SELECT CONNECTION_ID()')->fetchColumn(), LOCK_EX);
    try {
      $content = "%PDF-1.4\n" . str_repeat('x', 1024);
      (new CareerEntryFileService($db, new FileStorageService()))->add('education', (int)$argv[2], (int)$argv[3], 'career.pdf', 'application/pdf', $content);
      file_put_contents($argv[5], json_encode(['status' => 'accepted']));
    } catch (App\Services\UploadException $e) {
      file_put_contents($argv[5], json_encode(['status' => 'rejected']));
    } catch (Throwable $e) {
      file_put_contents($argv[5], json_encode(['status' => 'error', 'message' => $e->getMessage()]));
      exit(1);
    }
    PHP;
    $scriptFile = tempnam(sys_get_temp_dir(), 'career-quota-worker-');
    if ($scriptFile === false) {
      throw new RuntimeException('Unable to allocate worker script.');
    }
    file_put_contents($scriptFile, $script);
    $command = [
      PHP_BINARY,
      $scriptFile,
      dirname(__DIR__, 2),
      (string) $loginid,
      (string) $entryId,
      $ready,
      $result,
    ];
    try {
      $nullDevice = PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null';
      $process = proc_open(
        $command,
        [0 => ['pipe', 'r'], 1 => ['file', $nullDevice, 'w'], 2 => ['file', $nullDevice, 'w']],
        $pipes,
      );
      if (!is_resource($process)) {
        throw new RuntimeException('Unable to start career upload worker.');
      }
      $status = proc_get_status($process);
      if (!isset($status['pid']) || $status['pid'] < 1) {
        proc_close($process);
        throw new RuntimeException('Career worker did not expose a PID.');
      }
      if (isset($pipes[0]) && is_resource($pipes[0])) {
        fclose($pipes[0]);
      }
      $pid = $status['pid'];
      $this->workerResources[$pid] = [
        'process' => $process,
        'script' => $scriptFile,
        'exitCode' => null,
      ];
      return $pid;
    } catch (Throwable $error) {
      @unlink($scriptFile);
      throw $error;
    }
  }

  private function documentUsage(int $id): int
  {
    $stmt = $this->pdo->prepare(
      'SELECT COALESCE(SUM(LENGTH(content)), 0) FROM documents WHERE loginid = ?',
    );
    $stmt->execute([$id]);
    return (int) $stmt->fetchColumn();
  }

  private function tempFile(): string
  {
    $path = tempnam(sys_get_temp_dir(), 'quota-lock-');
    if ($path === false) {
      throw new RuntimeException('Unable to allocate worker synchronization file.');
    }
    // tempnam creates the path; existence must mean the child wrote its ID.
    unlink($path);
    return $path;
  }

  private function spawnPhotoSave(int $id, string $ready, string $result): int
  {
    $script = <<<'PHP'
    <?php
    require $argv[1] . '/vendor/autoload.php';
    use App\Services\PhotoService;
    use App\Services\FileStorageService;
    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s', getenv('DB_HOST') ?: '127.0.0.1', getenv('DB_PORT') ?: '3306', getenv('DB_DATABASE'));
    $connect = fn() => new PDO($dsn, getenv('DB_USERNAME') ?: null, getenv('DB_PASSWORD') ?: null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $id = (int)$argv[2];
    try {
      $db = $connect();
      file_put_contents($argv[5], (string)$db->query('SELECT CONNECTION_ID()')->fetchColumn(), LOCK_EX);
      $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=', true);
      (new PhotoService($db, new FileStorageService()))->save($id, 'tiny.png', 'image/png', $png);
      file_put_contents($argv[6], json_encode(['status' => 'accepted']));
    } catch (App\Services\UploadException $e) {
      file_put_contents($argv[6], json_encode(['status' => 'rejected']));
    } catch (Throwable $e) {
      file_put_contents($argv[6], json_encode(['status' => 'error', 'message' => $e->getMessage()]));
      exit(1);
    }
    PHP;
    $scriptFile = tempnam(sys_get_temp_dir(), 'quota-worker-');
    if ($scriptFile === false) {
      throw new RuntimeException('Unable to allocate worker script.');
    }
    file_put_contents($scriptFile, $script);
    $command = [
      PHP_BINARY,
      $scriptFile,
      dirname(__DIR__, 2),
      (string) $id,
      '0',
      '',
      $ready,
      $result,
    ];
    try {
      $nullDevice = PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null';
      $process = proc_open(
        $command,
        [0 => ['pipe', 'r'], 1 => ['file', $nullDevice, 'w'], 2 => ['file', $nullDevice, 'w']],
        $pipes,
      );
      if (!is_resource($process)) {
        throw new RuntimeException('Unable to start concurrent worker process.');
      }
      $status = proc_get_status($process);
      if (!isset($status['pid']) || $status['pid'] < 1) {
        proc_close($process);
        throw new RuntimeException('Concurrent worker process did not expose a PID.');
      }
      if (isset($pipes[0]) && is_resource($pipes[0])) {
        fclose($pipes[0]);
      }
      $pid = $status['pid'];
      $this->workerResources[$pid] = [
        'process' => $process,
        'script' => $scriptFile,
        'exitCode' => null,
      ];
      return $pid;
    } catch (Throwable $error) {
      @unlink($scriptFile);
      throw $error;
    }
  }

  /** @var array<int, array{process: resource, script: string, exitCode: ?int}> */
  private array $workerResources = [];

  private function waitForReadyWorker(string $readyPath, string $resultPath, int $pid): void
  {
    $deadline = microtime(true) + 5;
    while (microtime(true) < $deadline) {
      if (is_file($readyPath)) {
        $connectionId = trim((string) file_get_contents($readyPath));
        if (ctype_digit($connectionId) && (int) $connectionId > 0) {
          return;
        }
      }
      if (is_file($resultPath)) {
        $this->fail(
          'Concurrent worker failed before lock attempt: ' .
            (string) file_get_contents($resultPath),
        );
      }
      $status = proc_get_status($this->workerResources[$pid]['process']);
      if (!$status['running']) {
        $this->workerResources[$pid]['exitCode'] = $status['exitcode'];
        $this->fail(
          'Concurrent worker exited before lock attempt (exit ' . $status['exitcode'] . ').',
        );
      }
      usleep(1000);
    }
    $this->fail('Concurrent worker did not publish its MySQL connection ID.');
  }

  private function waitForLockWait(
    int $workerConnectionId,
    int $holderConnectionId,
    string $resultPath,
    int $pid,
  ): void {
    $observerConnectionId = (int) $this->pdo->query('SELECT CONNECTION_ID()')->fetchColumn();
    $deadline = microtime(true) + 10;
    do {
      try {
        if ($this->hasUsersRecordWait($workerConnectionId, $holderConnectionId)) {
          return;
        }
      } catch (PDOException $error) {
        $sqlState = (string) $error->getCode();
        $nativeCode = isset($error->errorInfo[1]) ? (string) $error->errorInfo[1] : 'unavailable';
        $this->fail(
          'Cannot prove the intended users-row wait: MySQL Performance Schema ' .
            'data_lock_waits/data_locks/threads is unsupported or not visible ' .
            '(SQLSTATE ' .
            substr($sqlState, 0, 5) .
            ', native code ' .
            substr($nativeCode, 0, 12) .
            '). ' .
            $this->lockWaitDiagnostics(
              $workerConnectionId,
              $holderConnectionId,
              $observerConnectionId,
            ),
        );
      }
      if (is_file($resultPath)) {
        $this->fail(
          'Concurrent PhotoService operation completed before entering lock wait: ' .
            (string) file_get_contents($resultPath),
        );
      }
      $status = proc_get_status($this->workerResources[$pid]['process']);
      if (!$status['running']) {
        $this->workerResources[$pid]['exitCode'] = $status['exitcode'];
        $this->fail(
          'Concurrent worker exited before entering lock wait (exit ' . $status['exitcode'] . ').',
        );
      }
      usleep(1000);
    } while (microtime(true) < $deadline);
    $this->fail(
      'Second PhotoService connection did not expose a users-row wait. ' .
        $this->lockWaitDiagnostics($workerConnectionId, $holderConnectionId, $observerConnectionId),
    );
  }

  /**
   * Confirm a Performance Schema lock edge for these exact sessions and the
   * users table. Only this evidence can release the test's synchronization
   * barrier; process-list and INNODB_TRX state are diagnostics only.
   */
  private function hasUsersRecordWait(int $workerConnectionId, int $holderConnectionId): bool
  {
    $sql = <<<'SQL'
      SELECT COUNT(*)
      FROM performance_schema.data_lock_waits w
      JOIN performance_schema.data_locks requested
        ON requested.ENGINE = w.ENGINE
       AND requested.ENGINE_LOCK_ID = w.REQUESTING_ENGINE_LOCK_ID
      JOIN performance_schema.data_locks blocking
        ON blocking.ENGINE = w.ENGINE
       AND blocking.ENGINE_LOCK_ID = w.BLOCKING_ENGINE_LOCK_ID
      JOIN performance_schema.threads requester
        ON requester.THREAD_ID = w.REQUESTING_THREAD_ID
      JOIN performance_schema.threads blocker
        ON blocker.THREAD_ID = w.BLOCKING_THREAD_ID
      WHERE requester.PROCESSLIST_ID = ?
        AND blocker.PROCESSLIST_ID = ?
        AND requested.OBJECT_SCHEMA = DATABASE()
        AND requested.OBJECT_NAME = 'users'
        AND requested.LOCK_TYPE = 'RECORD'
        AND requested.LOCK_MODE LIKE 'X%'
        AND requested.LOCK_DATA IS NOT NULL
        AND requested.LOCK_DATA = blocking.LOCK_DATA
        AND blocking.OBJECT_SCHEMA = DATABASE()
        AND blocking.OBJECT_NAME = 'users'
        AND blocking.LOCK_TYPE = 'RECORD'
        AND blocking.LOCK_MODE LIKE 'X%'
    SQL;
    $stmt = $this->pdo->prepare($sql);
    $stmt->execute([$workerConnectionId, $holderConnectionId]);
    return (int) $stmt->fetchColumn() > 0;
  }

  private function lockWaitDiagnostics(
    int $workerConnectionId,
    int $holderConnectionId,
    int $observerConnectionId,
  ): string {
    try {
      $trx = $this->pdo->prepare(
        'SELECT trx_mysql_thread_id, trx_state FROM information_schema.innodb_trx WHERE trx_mysql_thread_id IN (?, ?) LIMIT 4',
      );
      $trx->execute([$workerConnectionId, $holderConnectionId]);
      $transactions = $trx->fetchAll(PDO::FETCH_ASSOC);
      $process = $this->pdo->prepare(
        'SELECT ID, COMMAND, TIME, STATE FROM information_schema.processlist WHERE ID IN (?, ?) LIMIT 2',
      );
      $process->execute([$workerConnectionId, $holderConnectionId]);
      $processes = $process->fetchAll(PDO::FETCH_ASSOC);
      foreach ($processes as &$row) {
        $row['STATE'] = substr((string) ($row['STATE'] ?? ''), 0, 120);
      }
      unset($row);
      return 'worker_connection=' .
        $workerConnectionId .
        '; holder_connection=' .
        $holderConnectionId .
        '; observer_connection=' .
        $observerConnectionId .
        '; transactions=' .
        json_encode($transactions) .
        '; processlist=' .
        json_encode($processes);
    } catch (Throwable $error) {
      return 'worker_connection=' .
        $workerConnectionId .
        '; holder_connection=' .
        $holderConnectionId .
        '; observer_connection=' .
        $observerConnectionId .
        '; diagnostics_unavailable=' .
        substr($error->getMessage(), 0, 160);
    }
  }

  private function waitForChild(int $pid): void
  {
    $process = $this->workerResources[$pid]['process'];
    $deadline = microtime(true) + 10;
    do {
      $status = proc_get_status($process);
      if (!$status['running']) {
        // PHP may return exitcode=-1 on subsequent reads after the first
        // completed status; capture it exactly once.
        $this->workerResources[$pid]['exitCode'] = $status['exitcode'];
        $this->assertSame(0, $this->workerResources[$pid]['exitCode']);
        return;
      }
      usleep(1000);
    } while (microtime(true) < $deadline);
    $this->fail('Concurrent operation did not finish');
  }

  private function cleanupProcess(int $pid): void
  {
    if (!isset($this->workerResources[$pid])) {
      return;
    }
    $process = $this->workerResources[$pid]['process'];
    $script = $this->workerResources[$pid]['script'];
    $status = proc_get_status($process);
    if ($status['running']) {
      proc_terminate($process);
      proc_close($process);
    } else {
      if ($this->workerResources[$pid]['exitCode'] === null) {
        $this->workerResources[$pid]['exitCode'] = $status['exitcode'];
      }
      proc_close($process);
    }
    @unlink($script);
    unset($this->workerResources[$pid]);
  }

  private function dropTables(): void
  {
    if (!$this->pdo) {
      return;
    }
    try {
      if ($this->createdDocumentsTable) {
        $this->pdo->exec('DROP TABLE documents');
        $this->createdDocumentsTable = false;
      }
      if ($this->insertedProfileIds) {
        $delete = $this->pdo->prepare('DELETE FROM users WHERE loginid = ?');
        foreach ($this->insertedProfileIds as $id) {
          $delete->execute([$id]);
        }
      }
      if ($this->insertedAuthIds) {
        $delete = $this->pdo->prepare('DELETE FROM authentification WHERE id = ?');
        foreach ($this->insertedAuthIds as $id) {
          $delete->execute([$id]);
        }
      }
    } catch (Throwable) {
      // Preserve the original test/setup failure.
    }
  }

  private function assertCanObserveOtherTransactions(): void
  {
    $grants = $this->pdo->query('SHOW GRANTS FOR CURRENT_USER()')->fetchAll(PDO::FETCH_COLUMN);
    $canObserve = false;
    foreach ($grants as $grant) {
      if (stripos($grant, 'ALL PRIVILEGES') !== false || preg_match('/\bPROCESS\b/i', $grant)) {
        $canObserve = true;
        break;
      }
    }
    if (!$canObserve) {
      self::fail(
        'MYSQL_LOCK_TEST requires MySQL PROCESS or ALL PRIVILEGES to observe the child lock wait (CI service account must be root).',
      );
    }
  }
}
