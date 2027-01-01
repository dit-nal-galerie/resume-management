<?php
declare(strict_types=1);

// Test-only router: nothing reaches Slim until the backend process itself has
// checked both its effective config and the connected database for this request.
require __DIR__ . '/../../../backend-php/vendor/autoload.php';
require __DIR__ . '/serverUuidGuard.php';
require __DIR__ . '/mutationGuard.php';
require __DIR__ . '/runScopeGuard.php';
require __DIR__ . '/jwtGuard.php';
require __DIR__ . '/diagnosticLogPathGuard.php';

use App\Config\ConfigLoader;
use App\Config\DB;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;

// Match public/index.php's immutable dotenv loading before reading $_ENV. This
// keeps the guard and application on one effective secret (process env wins).
foreach ([__DIR__ . '/../../../backend-php/.env', __DIR__ . '/../../../config/.env'] as $envFile) {
  if (is_file($envFile)) {
    \Dotenv\Dotenv::createImmutable(dirname($envFile), basename($envFile))->safeLoad();
  }
}

try {
  $marker = getenv('REAL_STACK_MARKER');
  $instance = getenv('REAL_STACK_INSTANCE');
  $login = getenv('REAL_STACK_LOGIN');
  $email = getenv('REAL_STACK_EMAIL');
  $password = getenv('REAL_STACK_PASSWORD');
  if (
    getenv('APP_ENV') !== 'ki' ||
    getenv('DB_DATABASE') !== 'bewerbungs_test' ||
    !is_string($marker) ||
    !preg_match('/^realstack-[a-f0-9]{32}$/D', $marker) ||
    !is_string($instance) ||
    !preg_match('/^[a-f0-9]{64}$/D', $instance) ||
    !is_string($login) ||
    !is_string($email) ||
    !is_string($password)
  ) {
    throw new RuntimeException('Invalid harness configuration');
  }
  $config = ConfigLoader::load('ki');
  if (
    $config['DB_NAME'] !== 'bewerbungs_test' ||
    !in_array($config['DB_HOST'], ['localhost', '127.0.0.1'], true) ||
    (string) $config['DB_PORT'] !== getenv('REAL_STACK_DB_PORT')
  ) {
    throw new RuntimeException('Invalid database target');
  }
  $db = new PDO(DB::dsn($config), $config['DB_USER'], $config['DB_PASSWORD'], DB::sslOptions());
  $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
  if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'bewerbungs_test') {
    throw new RuntimeException('Unexpected connected database');
  }
  assertRealStackServerUuid(
    getenv('REAL_STACK_DB_SERVER_UUID'),
    fn(string $sql) => $db->query($sql)->fetchColumn(),
  );
  // Fail closed when the career attachment schema is unavailable.
  $db->query('SELECT id, userid, institution FROM user_education LIMIT 0');
  $db->query('SELECT id, userid, employer FROM user_experience LIMIT 0');
  $db->query('SELECT id, education_id, file_name FROM career_entry_files LIMIT 0');
  $db->query('SELECT id, userid, category, title FROM skill_lists LIMIT 0');
  $db->query('SELECT id, list_id, userid, name FROM skill_items LIMIT 0');

  $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
  $method = $_SERVER['REQUEST_METHOD'];
  if ($path === '/__real_stack_ready' && $method === 'GET') {
    header('Content-Type: text/plain');
    echo $instance;
    return;
  }
  if ($method === 'OPTIONS') {
    assertRealStackPreflightAllowed(
      $_SERVER['HTTP_ORIGIN'] ?? '',
      $_SERVER['HTTP_ACCESS_CONTROL_REQUEST_METHOD'] ?? '',
      $path,
      $_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS'] ?? '',
    );
    header('Access-Control-Allow-Origin: http://127.0.0.1:43177');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE');
    header(
      'Access-Control-Allow-Headers: Content-Type, X-Expected-Login-Id, X-Expected-Session-Id',
    );
    header('Vary: Origin');
    http_response_code(204);
    return;
  }

  // Registration/login are the only unauthenticated exceptions. All other
  // reads and writes are bound to the run's JWT and current DB ownership rows.
  $runAccount = false;
  $runEducation = false;
  $runExperience = false;
  $runSkillList = false;
  $runSkillItem = false;
  $claims = null;
  $accountRow = false;
  if (!in_array($path, ['/createOrUpdateUser', '/login'], true)) {
    $token = $_COOKIE['token'] ?? null;
    if (!is_string($token) || $token === '') {
      throw new RuntimeException('Missing run account JWT');
    }
    $claims = JWT::decode($token, new Key(realStackJwtSecret($_ENV), 'HS256'));
    $account = $db->prepare(
      'SELECT a.id AS loginid, a.loginname, u.userid, u.email FROM authentification a JOIN users u ON u.loginid = a.id WHERE a.loginname = ? AND u.email = ?',
    );
    $account->execute([$login, $email]);
    $accountRow = $account->fetch(PDO::FETCH_ASSOC);
    $runAccount = realStackClaimsMatchAccount($claims, $accountRow, $login, $email);
    $expectedLoginId = $_SERVER['HTTP_X_EXPECTED_LOGIN_ID'] ?? null;
    if (
      $expectedLoginId !== null &&
      (!is_string($expectedLoginId) ||
        !hash_equals((string) ($claims->loginid ?? ''), $expectedLoginId))
    ) {
      throw new RuntimeException('Expected identity header does not match JWT');
    }
    if (!$runAccount) {
      throw new RuntimeException('JWT does not identify this test run account');
    }
    if (
      preg_match('#^/me/education/([1-9][0-9]*)(?:/files(?:/[1-9][0-9]*)?)?$#D', $path, $entryMatch)
    ) {
      $record = $db->prepare(
        'SELECT e.id, e.institution, u.loginid, u.userid FROM user_education e JOIN users u ON u.userid = e.userid WHERE e.id = ? AND e.institution = ? AND u.loginid = ? AND u.userid = ?',
      );
      $record->execute([
        $entryMatch[1],
        $marker,
        (int) ($claims->loginid ?? 0),
        (int) ($claims->userId ?? 0),
      ]);
      $runEducation = realStackEducationMatchesAccount(
        $claims,
        $accountRow,
        $record->fetch(PDO::FETCH_ASSOC),
        $login,
        $email,
        $marker,
        (int) $entryMatch[1],
      );
      if (!$runEducation) {
        throw new RuntimeException('Education record is not owned by this test run');
      }
    }
    if (preg_match('#^/me/experience/([1-9][0-9]*)(?:/files)?$#D', $path, $entryMatch)) {
      $record = $db->prepare(
        'SELECT e.id, e.employer, u.loginid, u.userid FROM user_experience e JOIN users u ON u.userid = e.userid WHERE e.id = ? AND e.employer = ? AND u.loginid = ? AND u.userid = ?',
      );
      $record->execute([$entryMatch[1], $marker, $accountRow['loginid'], $accountRow['userid']]);
      $runExperience = realStackExperienceMatchesAccount(
        $claims,
        $accountRow,
        $record->fetch(PDO::FETCH_ASSOC),
        $login,
        $email,
        $marker,
        (int) $entryMatch[1],
      );
      if (!$runExperience) {
        throw new RuntimeException('Experience record is not owned by this test run');
      }
    }
    if (preg_match('#^/me/skill-lists/([1-9][0-9]*)/items(?:/batch)?$#D', $path, $entryMatch)) {
      $record = $db->prepare(
        "SELECT id, userid, category, title FROM skill_lists WHERE id = ? AND userid = ? AND category = 'other' AND title IS NULL",
      );
      $record->execute([$entryMatch[1], $accountRow['userid']]);
      $runSkillList = realStackSkillListMatchesAccount(
        $record->fetch(PDO::FETCH_ASSOC),
        $accountRow,
        (int) $entryMatch[1],
      );
      if (!$runSkillList) {
        throw new RuntimeException('Skill list is not owned by this test run');
      }
    }
    if (preg_match('#^/me/skill-items/([1-9][0-9]*)$#D', $path, $entryMatch)) {
      $record = $db->prepare(
        "SELECT i.id, i.userid, i.name, l.userid AS list_userid, l.category, l.title FROM skill_items i JOIN skill_lists l ON l.id = i.list_id AND l.userid = i.userid WHERE i.id = ? AND BINARY i.name = BINARY ? AND i.userid = ? AND l.category = 'other' AND l.title IS NULL",
      );
      $record->execute([$entryMatch[1], $marker, $accountRow['userid']]);
      $runSkillItem = realStackSkillItemMatchesAccount(
        $record->fetch(PDO::FETCH_ASSOC),
        $accountRow,
        (int) $entryMatch[1],
        $marker,
      );
      if (!$runSkillItem) {
        throw new RuntimeException('Skill item is not owned by this test run');
      }
    }
  }
  assertRealStackRouteAllowed(
    $method,
    $path,
    $runAccount,
    $runEducation,
    $runExperience,
    $runSkillList,
    $runSkillItem,
  );
  if ($path === '/__real_stack_keyword_check' || ($method === 'PUT' && $path === '/me/keywords')) {
    $check = $db->prepare(
      'SELECT name, keywords FROM users WHERE userid = ? AND loginid = ? AND email = ?',
    );
    $check->execute([$accountRow['userid'], $accountRow['loginid'], $email]);
    $keywordRow = $check->fetch(PDO::FETCH_ASSOC);
    assertRealStackKeywordAccount($keywordRow, $marker, $method === 'PUT');
    if ($method === 'GET') {
      header('Content-Type: application/json');
      echo json_encode(['keywords' => $keywordRow['keywords']]);
      return;
    }
  }
  if ($method === 'GET' && $path === '/__real_stack_skill_check') {
    $checkId = realStackPositiveId($_SERVER['HTTP_X_EXPECTED_ENTRY_ID'] ?? null);
    if ($checkId === null) {
      throw new RuntimeException('Missing skill identity');
    }
    $check = $db->prepare(
      'SELECT i.id, i.userid, i.name, l.category, l.title, l.userid AS list_userid FROM skill_items i JOIN skill_lists l ON l.id = i.list_id WHERE BINARY i.name = BINARY ? OR i.id = ?',
    );
    $check->execute([$marker, $checkId]);
    $rows = $check->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as $row) {
      if (
        !realStackSkillItemMatchesAccount(
          $row,
          $accountRow,
          realStackPositiveId($row['id']) ?? 0,
          $marker,
        )
      ) {
        throw new RuntimeException('Skill identity belongs to another record or account');
      }
    }
    header('Content-Type: application/json');
    echo json_encode(['ids' => array_map('intval', array_column($rows, 'id'))]);
    return;
  }
  if ($method === 'GET' && $path === '/__real_stack_education_check') {
    $checkId = realStackPositiveId($_SERVER['HTTP_X_EXPECTED_ENTRY_ID'] ?? null);
    if ($checkId === null) {
      throw new RuntimeException('Missing education identity');
    }
    $check = $db->prepare(
      'SELECT e.id, e.userid, e.institution FROM user_education e WHERE e.institution = ? OR e.id = ?',
    );
    $check->execute([$marker, $checkId]);
    $rows = $check->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as $row) {
      if (
        realStackPositiveId($row['userid']) !== realStackPositiveId($accountRow['userid']) ||
        $row['institution'] !== $marker
      ) {
        throw new RuntimeException('Education identity belongs to another record or account');
      }
    }
    $fileId = realStackPositiveId($_SERVER['HTTP_X_EXPECTED_FILE_ID'] ?? null);
    if ($fileId === null) {
      throw new RuntimeException('Missing education file identity');
    }
    // Query the exact primary key without a parent filter: a surviving or
    // unexpectedly reassigned row must never be mistaken for a deletion.
    $fileCheck = $db->prepare(
      'SELECT id, userid, education_id, experience_id, file_name, LENGTH(content) AS content_length FROM career_entry_files WHERE id = ?',
    );
    $fileCheck->execute([$fileId]);
    $fileRow = $fileCheck->fetch(PDO::FETCH_ASSOC);
    if (
      $fileRow !== false &&
      !realStackEducationFileMatchesAccount($fileRow, $accountRow, $checkId, $fileId, $marker)
    ) {
      throw new RuntimeException('Education file identity belongs to another record or account');
    }
    header('Content-Type: application/json');
    echo json_encode([
      'ids' => array_map('intval', array_column($rows, 'id')),
      'file' =>
        $fileRow === false
          ? null
          : [
            'id' => (int) $fileRow['id'],
            'contentLength' => (int) $fileRow['content_length'],
          ],
    ]);
    return;
  }
  if ($method === 'GET' && $path === '/__real_stack_experience_check') {
    $checkId = realStackPositiveId($_SERVER['HTTP_X_EXPECTED_ENTRY_ID'] ?? null);
    if ($checkId === null) {
      throw new RuntimeException('Missing experience identity');
    }
    $check = $db->prepare(
      'SELECT e.id, e.userid FROM user_experience e WHERE e.employer = ? OR e.id = ?',
    );
    $check->execute([$marker, $checkId]);
    $rows = $check->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as $row) {
      if (realStackPositiveId($row['userid']) !== realStackPositiveId($accountRow['userid'])) {
        throw new RuntimeException('Experience marker belongs to another account');
      }
    }
    header('Content-Type: application/json');
    echo json_encode(['ids' => array_map('intval', array_column($rows, 'id'))]);
    return;
  }
  if (!in_array($method, ['GET'], true)) {
    if ($method === 'DELETE' && file_get_contents('php://input') !== '') {
      throw new RuntimeException('Unexpected delete payload');
    }
    $body = in_array($method, ['POST', 'PUT', 'PATCH'], true)
      ? json_decode((string) file_get_contents('php://input'), true)
      : null;
    if ($method === 'POST' && $path === '/createOrUpdateUser') {
      assertRealStackRegistrationAvailable(
        function (string $candidate) use ($db): bool {
          $check = $db->prepare('SELECT 1 FROM authentification WHERE loginname = ? LIMIT 1');
          $check->execute([$candidate]);
          return $check->fetchColumn() !== false;
        },
        function (string $candidate) use ($db): bool {
          $check = $db->prepare('SELECT 1 FROM users WHERE email = ? LIMIT 1');
          $check->execute([$candidate]);
          return $check->fetchColumn() !== false;
        },
        $login,
        $email,
      );
    }
    if (
      $method === 'POST' &&
      preg_match('#^/me/education/[1-9][0-9]*/files$#D', $path) === 1 &&
      (array_keys($_FILES) !== ['file'] ||
        ($_FILES['file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK ||
        ($_FILES['file']['size'] ?? 0) > 5 * 1024 * 1024)
    ) {
      throw new RuntimeException('Unexpected attachment upload payload');
    }
    assertRealStackMutationAllowed(
      $method,
      $path,
      $body,
      $marker,
      $login,
      $email,
      $password,
      $runAccount,
      $runEducation,
      $_FILES['file']['name'] ?? null,
      $runExperience,
      $runSkillList,
      $runSkillItem,
    );
    if ($method === 'POST' && $path === '/me/skill-lists') {
      $check = $db->prepare('SELECT COUNT(*) FROM skill_lists WHERE userid = ?');
      $check->execute([$accountRow['userid']]);
      if ((int) $check->fetchColumn() !== 0) {
        throw new RuntimeException('Run account already has a skill list');
      }
    }
    if (
      $method === 'POST' &&
      preg_match('#^/me/skill-lists/[1-9][0-9]*/items/batch$#D', $path) === 1
    ) {
      $check = $db->prepare('SELECT COUNT(*) FROM skill_items WHERE BINARY name = BINARY ?');
      $check->execute([$marker]);
      if ((int) $check->fetchColumn() !== 0) {
        throw new RuntimeException('Skill marker already exists');
      }
    }
    if ($method === 'POST' && $path === '/me/education') {
      $check = $db->prepare('SELECT COUNT(*) FROM user_education WHERE institution = ?');
      $check->execute([$marker]);
      if ((int) $check->fetchColumn() !== 0) {
        throw new RuntimeException('Marker already exists');
      }
    }
    if ($method === 'POST' && $path === '/me/experience') {
      $check = $db->prepare('SELECT COUNT(*) FROM user_experience WHERE employer = ?');
      $check->execute([$marker]);
      if ((int) $check->fetchColumn() !== 0) {
        throw new RuntimeException('Marker already exists');
      }
    }
  } elseif (
    !in_array(
      $path,
      [
        '/me',
        '/meanrede',
        '/me/education',
        '/me/experience',
        '/me/skill-lists',
        '/me/skill-level-preferences',
      ],
      true,
    ) &&
    preg_match('#^/me/skill-lists/[1-9][0-9]*/items$#D', $path) !== 1 &&
    preg_match('#^/me/education/[1-9][0-9]*/files(?:/[1-9][0-9]*)?$#D', $path) !== 1 &&
    preg_match('#^/me/experience/[1-9][0-9]*/files$#D', $path) !== 1
  ) {
    throw new RuntimeException('Read route not permitted by harness');
  }
} catch (Throwable $e) {
  $status = 503;
  $diagnostic = realStackGuardDiagnostic(
    $e,
    $_SERVER['REQUEST_METHOD'] ?? '',
    parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '',
    $status,
  );
  $diagnosticLog = getenv('REAL_STACK_DIAGNOSTIC_LOG');
  $tempDirectory = realpath(sys_get_temp_dir());
  if (realStackDiagnosticLogIsAllowed($diagnosticLog, $tempDirectory)) {
    @file_put_contents(
      $diagnosticLog,
      gmdate('c') . ' ' . $diagnostic . PHP_EOL,
      FILE_APPEND | LOCK_EX,
    );
  }
  http_response_code($status);
  header('Content-Type: text/plain');
  echo 'Real-stack safety guard rejected request';
  return;
}

require __DIR__ . '/../../../backend-php/public/index.php';
