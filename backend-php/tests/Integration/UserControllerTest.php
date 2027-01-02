<?php

declare(strict_types=1);

use App\Controllers\UserController;
use PHPUnit\Framework\TestCase;
use Psr\Http\Message\ServerRequestInterface;

/**
 * S-06: UserController – Validierung, Fehlerkeys und Statuscodes aller
 * Endpunkte (/login, /createOrUpdateUser, /me, /changeAccessData, ...).
 *
 * Der Controller verbindet sich im Konstruktor per DB::connect() (MySQL).
 * Für die Tests wird der Konstruktor deshalb übersprungen und das private
 * $db per Reflection auf die SQLite-Test-DB gesetzt – gleiches Prinzip wie
 * ConsentServiceTest (SQLite + tests/schema-DDL), nur am Controller.
 */
class UserControllerTest extends TestCase
{
  use TestHelpers;

  private UserController $controller;
  private PDO $pdo;

  protected function setUp(): void
  {
    $this->pdo = new PDO('sqlite::memory:');
    $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

    // UNIQUE erzwingt den catch-Pfad von createAccount (Duplicate-Insert),
    // die CHECK-Regel den Rollback-Pfad von createUser (INSERT users).
    $this->pdo->exec(
      'CREATE TABLE authentification (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        loginname TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL
      )',
    );
    $this->pdo->exec(
      "CREATE TABLE users (
        userid INTEGER PRIMARY KEY AUTOINCREMENT,
        loginid INTEGER,
        name TEXT,
        email TEXT CHECK (email IS NULL OR email <> 'blocked@example.com'),
        anrede INTEGER,
        city TEXT,
        street TEXT,
        houseNumber TEXT,
        postalCode TEXT,
         phone TEXT,
         mobile TEXT,
         title INTEGER NOT NULL DEFAULT 0
      )",
    );
    $this->pdo->exec('CREATE TABLE anrede (id INTEGER PRIMARY KEY, text TEXT)');
    $this->pdo->exec(
      'CREATE TABLE titles (id INTEGER PRIMARY KEY, value TEXT NOT NULL, position TEXT NOT NULL)',
    );
    $this->pdo->exec(
      "INSERT INTO titles (id, value, position) VALUES (0, 'profile.title.none', 'prefix'), (3, 'profile.title.doctor', 'prefix'), (8, 'profile.title.llm', 'suffix')",
    );
    // S-08: audit_log (SQLite-Pendant aus tests/schema.sql) für die
    // Audit-Integrations-Tests (login/logout/password_change).
    $this->pdo->exec(
      'CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        loginid INTEGER,
        action VARCHAR(50) NOT NULL,
        ip_hash CHAR(64),
        user_agent VARCHAR(255),
        meta TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )',
    );

    $hash = password_hash('secret', PASSWORD_BCRYPT);
    $this->pdo->exec(
      "INSERT INTO authentification (id, loginname, password) VALUES (1, 'john', '$hash')",
    );
    $this->pdo->exec(
      "INSERT INTO users (userid, loginid, name, email, anrede, city)
       VALUES (1, 1, 'John Doe', 'john@example.com', 1, 'Teststadt')",
    );
    $this->pdo->exec("INSERT INTO anrede (id, text) VALUES (0, 'Keine'), (1, 'Anrede')");

    $rc = new ReflectionClass(UserController::class);
    $this->controller = $rc->newInstanceWithoutConstructor();
    $rc->getProperty('db')->setValue($this->controller, $this->pdo);
  }

  /** Request mit rohem JSON-Body (login() liest getBody(), nicht getParsedBody()). */
  private function jsonRequest(array $body, ?string $token = null): ServerRequestInterface
  {
    $stream = fopen('php://temp', 'r+');
    fwrite($stream, (string) json_encode($body));
    rewind($stream);

    return $this->makeRequest('POST', '/login', [], [], $token)->withBody(
      new \Slim\Psr7\Stream($stream),
    );
  }

  /** Fängt error_log() ab, um den Pfad zu prüfen und die Ausgabe sauber zu halten. */
  private function captureErrorLog(callable $fn): array
  {
    $logFile = tempnam(sys_get_temp_dir(), 's06log');
    $previous = ini_get('error_log');
    ini_set('error_log', $logFile);

    try {
      $result = $fn();
    } finally {
      ini_set('error_log', $previous === false ? '' : $previous);
    }

    $logged =
      is_string($logFile) && file_exists($logFile) ? (string) file_get_contents($logFile) : '';
    if (is_string($logFile) && file_exists($logFile)) {
      unlink($logFile);
    }

    return [$result, $logged];
  }

  /* ---------------------------------------------------------------------
   * createOrUpdateUser
   * ------------------------------------------------------------------- */

  public function testCreateOrUpdateUserRequiresEmail(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', ['isNew' => true]),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingRequiredFields',
      $this->jsonBody($response)['error'],
    );
  }

  public function testCreateOrUpdateUserRequiresLoginFieldsWhenNew(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => true,
        'email' => 'jane@example.com',
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingRequiredFields',
      $this->jsonBody($response)['error'],
    );
  }

  public function testRegistrationRejectsMissingAnredeWithoutCreatingPartialRecords(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => true,
        'email' => 'new@example.com',
        'loginname' => 'newuser',
        'password' => 'secret',
        'password2' => 'secret',
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.invalidAnrede',
      $this->jsonBody($response)['error'],
    );
    $this->assertSame(
      1,
      (int) $this->pdo->query('SELECT COUNT(*) FROM authentification')->fetchColumn(),
    );
    $this->assertSame(1, (int) $this->pdo->query('SELECT COUNT(*) FROM users')->fetchColumn());
  }

  public function testRegistrationRejectsInvalidAnredeWithoutCreatingPartialRecords(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => true,
        'email' => 'new@example.com',
        'loginname' => 'newuser',
        'password' => 'secret',
        'password2' => 'secret',
        'anrede' => 999,
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.invalidAnrede',
      $this->jsonBody($response)['error'],
    );
    $this->assertSame(
      1,
      (int) $this->pdo->query('SELECT COUNT(*) FROM authentification')->fetchColumn(),
    );
    $this->assertSame(1, (int) $this->pdo->query('SELECT COUNT(*) FROM users')->fetchColumn());
  }

  public function testRegistrationPersistsAnredeZero(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => true,
        'email' => 'new@example.com',
        'loginname' => 'newuser',
        'password' => 'secret',
        'password2' => 'secret',
        'anrede' => 0,
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(201, $response->getStatusCode());
    $this->assertSame(
      0,
      (int) $this->pdo
        ->query("SELECT anrede FROM users WHERE email = 'new@example.com'")
        ->fetchColumn(),
    );
  }

  public function testUpdateWithoutTokenIsUnauthorized(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => false,
        'email' => 'john@example.com',
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame('backend.error.auth.unauthorized', $this->jsonBody($response)['error']);
  }

  public function testCreateUserRejectsPasswordMismatch(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => true,
        'loginname' => 'jane',
        'password' => 'first',
        'password2' => 'second',
        'email' => 'jane@example.com',
        'anrede' => 0,
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.passwordMismatch',
      $this->jsonBody($response)['error'],
    );
  }

  public function testCreateUserRejectsDuplicateLoginname(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => true,
        'loginname' => 'john',
        'password' => 'pw',
        'password2' => 'pw',
        'email' => 'other@example.com',
        'anrede' => 0,
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(409, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.userAlreadyExists',
      $this->jsonBody($response)['error'],
    );
    $this->assertSame(
      1,
      (int) $this->pdo->query('SELECT COUNT(*) FROM authentification')->fetchColumn(),
    );
  }

  public function testCreateUserRejectsTakenEmail(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => true,
        'loginname' => 'jane',
        'password' => 'pw',
        'password2' => 'pw',
        'email' => 'john@example.com',
        'anrede' => 0,
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(409, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.userAlreadyExists',
      $this->jsonBody($response)['error'],
    );
    $this->assertSame(1, (int) $this->pdo->query('SELECT COUNT(*) FROM users')->fetchColumn());
  }

  public function testCreateUserSucceeds(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest('POST', '/createOrUpdateUser', [
        'isNew' => true,
        'loginname' => 'jane',
        'password' => 'geheim',
        'password2' => 'geheim',
        'email' => 'jane@example.com',
        'name' => 'Jane Doe',
        'anrede' => 0,
      ]),
      $this->makeResponse(),
    );

    $this->assertSame(201, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);

    $auth = $this->pdo
      ->query("SELECT id, loginname FROM authentification WHERE loginname = 'jane'")
      ->fetch();
    $this->assertNotFalse($auth);
    $user = $this->pdo
      ->query("SELECT loginid, name FROM users WHERE email = 'jane@example.com'")
      ->fetch();
    $this->assertNotFalse($user);
    $this->assertSame((int) $auth['id'], (int) $user['loginid']);
    $this->assertSame('Jane Doe', $user['name']);
  }

  public function testCreateUserDatabaseFailureRollsBackWithoutDetails(): void
  {
    // INSERT in users verletzt die CHECK-Regel → catch-Pfad (S-06: nur
    // i18n-Key im Body, Details ausschließlich im error_log).
    [$response, $logged] = $this->captureErrorLog(
      fn() => $this->controller->createOrUpdateUser(
        $this->makeRequest('POST', '/createOrUpdateUser', [
          'isNew' => true,
          'loginname' => 'blocked',
          'password' => 'pw',
          'password2' => 'pw',
          'email' => 'blocked@example.com',
          'anrede' => 0,
        ]),
        $this->makeResponse(),
      ),
    );

    $this->assertSame(500, $response->getStatusCode());
    $this->assertSame('backend.error.internal', $this->jsonBody($response)['error']);
    // Rollback: die authentification-Zeile aus demselben Transaktionsstart fehlt wieder.
    $this->assertSame(
      1,
      (int) $this->pdo->query('SELECT COUNT(*) FROM authentification')->fetchColumn(),
    );
    $this->assertStringContainsString('[createUser]', $logged);
    $this->assertStringNotContainsString(
      'blocked@example.com',
      json_encode($this->jsonBody($response)),
    );
  }

  public function testUpdateUserRejectsWrongPassword(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest(
        'POST',
        '/createOrUpdateUser',
        [
          'isNew' => false,
          'email' => 'john@example.com',
          'password' => 'falsch',
        ],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame('backend.error.auth.invalidPassword', $this->jsonBody($response)['error']);
  }

  public function testUpdateUserSucceeds(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest(
        'POST',
        '/createOrUpdateUser',
        [
          'isNew' => false,
          'email' => 'john.neu@example.com',
          'password' => 'secret',
          'name' => 'John Neu',
        ],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);

    $user = $this->pdo->query('SELECT name, email FROM users WHERE loginid = 1')->fetch();
    $this->assertSame('John Neu', $user['name']);
    $this->assertSame('john.neu@example.com', $user['email']);
  }

  public function testUpdateUserSavesPrefixAndSuffixTitleAndProfileReturnsIt(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest(
        'POST',
        '/createOrUpdateUser',
        [
          'email' => 'john@example.com',
          'password' => 'secret',
          'title' => 8,
        ],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );
    $this->assertSame(200, $response->getStatusCode());
    $profile = $this->controller->getUserProfile(
      $this->makeRequest('GET', '/me', [], [], $this->makeToken()),
      $this->makeResponse(),
    );
    $this->assertSame(8, (int) $this->jsonBody($profile)['title']);
  }

  public function testUpdateUserRejectsUnknownTitleWithoutWriting(): void
  {
    $response = $this->controller->createOrUpdateUser(
      $this->makeRequest(
        'POST',
        '/createOrUpdateUser',
        [
          'email' => 'changed@example.com',
          'password' => 'secret',
          'title' => 999,
        ],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );
    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame('backend.error.validation.invalidTitle', $this->jsonBody($response)['error']);
    $this->assertSame(
      'john@example.com',
      $this->pdo->query('SELECT email FROM users WHERE loginid = 1')->fetchColumn(),
    );
  }

  public function testUpdateUserWithoutLoginidIsUnauthorized(): void
  {
    // updateUser() ist privat und unterhalb der !loginid-Prüfung von
    // createOrUpdateUser erreichbar nur über diese direkte Invocation.
    $method = new ReflectionMethod(UserController::class, 'updateUser');
    $response = $method->invoke($this->controller, [], $this->makeResponse(), 0);

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame(
      'backend.error.auth.invalidTokenPayload',
      $this->jsonBody($response)['error'],
    );
  }

  /* ---------------------------------------------------------------------
   * createAccount
   * ------------------------------------------------------------------- */

  public function testCreateAccountRequiresLoginnameAndPassword(): void
  {
    $response = $this->controller->createAccount(
      $this->makeRequest('POST', '/account/create', []),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingFields',
      $this->jsonBody($response)['error'],
    );
  }

  public function testCreateAccountSucceeds(): void
  {
    $response = $this->controller->createAccount(
      $this->makeRequest('POST', '/account/create', ['loginname' => 'jane', 'password' => 'pw']),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame(2, (int) $this->jsonBody($response)['insertId']);
  }

  public function testCreateAccountDuplicateReturns500WithoutDetails(): void
  {
    // UNIQUE(loginname) → PDOException im try → catch (S-06: nur Key).
    [$response, $logged] = $this->captureErrorLog(
      fn() => $this->controller->createAccount(
        $this->makeRequest('POST', '/account/create', ['loginname' => 'john', 'password' => 'pw']),
        $this->makeResponse(),
      ),
    );

    $this->assertSame(500, $response->getStatusCode());
    $this->assertSame('backend.error.internal', $this->jsonBody($response)['error']);
    $this->assertStringContainsString('[createAccount]', $logged);
  }

  /* ---------------------------------------------------------------------
   * login
   * ------------------------------------------------------------------- */

  public function testLoginRequiresCredentials(): void
  {
    $response = $this->controller->login($this->jsonRequest([]), $this->makeResponse());

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingFields',
      $this->jsonBody($response)['error'],
    );
  }

  public function testLoginUnknownUserReturns404(): void
  {
    $response = $this->controller->login(
      $this->jsonRequest(['loginname' => 'ghost', 'password' => 'x']),
      $this->makeResponse(),
    );

    $this->assertSame(404, $response->getStatusCode());
    $this->assertSame('backend.error.notFound.userNotFound', $this->jsonBody($response)['error']);
  }

  public function testLoginWrongPasswordReturns401(): void
  {
    $response = $this->controller->login(
      $this->jsonRequest(['loginname' => 'john', 'password' => 'falsch']),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame('backend.error.auth.wrongPassword', $this->jsonBody($response)['error']);
  }

  public function testLoginWithoutProfileReturns404(): void
  {
    $hash = password_hash('secret', PASSWORD_BCRYPT);
    $this->pdo->exec(
      "INSERT INTO authentification (id, loginname, password) VALUES (2, 'orphan', '$hash')",
    );

    $response = $this->controller->login(
      $this->jsonRequest(['loginname' => 'orphan', 'password' => 'secret']),
      $this->makeResponse(),
    );

    $this->assertSame(404, $response->getStatusCode());
    $this->assertSame(
      'backend.error.notFound.userInfoNotFound',
      $this->jsonBody($response)['error'],
    );
  }

  public function testLoginSuccessReturnsName(): void
  {
    $response = $this->controller->login(
      $this->jsonRequest(['loginname' => 'john', 'password' => 'secret']),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame('John Doe', $this->jsonBody($response)['name']);
  }

  /* ---------------------------------------------------------------------
   * Profil / Anrede / Logout
   * ------------------------------------------------------------------- */

  public function testAnredeNameRequiresAuth(): void
  {
    $response = $this->controller->getUserAnredeAndName(
      $this->makeRequest(),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame('backend.error.auth.unauthorized', $this->jsonBody($response)['error']);
  }

  public function testAnredeNameReturnsProfile(): void
  {
    $this->pdo->exec('UPDATE users SET title = 3 WHERE loginid = 1');
    $response = $this->controller->getUserAnredeAndName(
      $this->makeAuthRequest('GET', '/meanrede'),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertSame('John Doe', $body['name']);
    $this->assertSame('Anrede', $body['anredeText']);
    $this->assertSame('profile.title.doctor', $body['titleKey']);
    $this->assertArrayNotHasKey('title', $body);
    $this->assertSame('prefix', $body['titlePosition']);
  }

  public function testAnredeNameUnknownUserReturns404(): void
  {
    $request = $this->makeRequest('GET', '/meanrede', [], [], $this->makeToken(['loginid' => 999]));
    $response = $this->controller->getUserAnredeAndName($request, $this->makeResponse());

    $this->assertSame(404, $response->getStatusCode());
    $this->assertSame('backend.error.notFound.userNotFound', $this->jsonBody($response)['message']);
  }

  public function testProfileRequiresAuth(): void
  {
    $response = $this->controller->getUserProfile(
      $this->makeRequest('GET', '/me'),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame('backend.error.auth.unauthorized', $this->jsonBody($response)['error']);
  }

  public function testProfileReturnsRow(): void
  {
    $sid = str_repeat('a', 43);
    $response = $this->controller->getUserProfile(
      $this->makeRequest('GET', '/me', [], [], $this->makeToken(['sid' => $sid])),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertSame('John Doe', $body['name']);
    $this->assertSame('john', $body['loginname']);
    $this->assertSame($sid, $body['sid']);
  }

  public function testProfileExcludesBinaryPhotoAndUsesTokenOwner(): void
  {
    $this->pdo->exec('ALTER TABLE users ADD COLUMN photo BLOB');
    $stmt = $this->pdo->prepare('UPDATE users SET photo = :photo WHERE loginid = 1');
    $stmt->bindValue(':photo', "\xff\xd8\xff\x00", PDO::PARAM_LOB);
    $stmt->execute();
    $this->pdo->exec(
      "INSERT INTO authentification (id, loginname, password) VALUES (2, 'jane', 'hash')",
    );
    $this->pdo->exec(
      "INSERT INTO users (userid, loginid, name, email) VALUES (2, 2, 'Jane', 'jane@example.com')",
    );

    foreach ([1 => 'John Doe', 2 => 'Jane'] as $loginid => $name) {
      $request = $this->makeRequest(
        'GET',
        '/me',
        [],
        [],
        $this->makeToken(['loginid' => $loginid]),
      );
      $response = $this->controller->getUserProfile($request, $this->makeResponse());
      $this->assertSame(200, $response->getStatusCode());
      $body = json_decode((string) $response->getBody(), true, 512, JSON_THROW_ON_ERROR);
      $this->assertSame($name, $body['name']);
      $this->assertSame($loginid, (int) $body['loginid']);
      $this->assertSame($loginid === 1 ? 'john' : 'jane', $body['loginname']);
      $this->assertArrayNotHasKey('photo', $body);
    }
  }

  public function testProfileUnknownUserReturns404(): void
  {
    $request = $this->makeRequest('GET', '/me', [], [], $this->makeToken(['loginid' => 999]));
    $response = $this->controller->getUserProfile($request, $this->makeResponse());

    $this->assertSame(404, $response->getStatusCode());
    $this->assertSame('backend.error.notFound.userNotFound', $this->jsonBody($response)['message']);
  }

  public function testGetAnredeReturnsList(): void
  {
    $response = $this->controller->getAnrede(
      $this->makeRequest('GET', '/getAnrede'),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $anrede = $this->jsonBody($response);
    $this->assertContains('Anrede', array_column($anrede, 'text'));
  }

  public function testGetTitlesReturnsPrefixSuffixAndDefaultTitle(): void
  {
    $response = $this->controller->getTitles(
      $this->makeRequest('GET', '/me/titles'),
      $this->makeResponse(),
    );
    $titles = $this->jsonBody($response);
    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame('profile.title.none', $titles[0]['value']);
    $this->assertSame('prefix', $titles[0]['position']);
    $this->assertSame('suffix', $titles[2]['position']);
  }

  public function testLogoutReturnsSuccess(): void
  {
    $response = $this->controller->logout(
      $this->makeRequest('POST', '/logout'),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame('backend.success.logout', $this->jsonBody($response)['message']);
  }

  /* ---------------------------------------------------------------------
   * changeAccessData
   * ------------------------------------------------------------------- */

  public function testChangeAccessRequiresAuthAndFields(): void
  {
    $response = $this->controller->changeAccessData(
      $this->makeRequest('POST', '/changeAccessData', ['loginname' => 'john']),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingFields',
      $this->jsonBody($response)['error'],
    );
  }

  public function testChangeAccessRequiresOldPassword(): void
  {
    $response = $this->controller->changeAccessData(
      $this->makeRequest(
        'POST',
        '/changeAccessData',
        ['loginname' => 'john', 'email' => 'john@example.com'],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingFields',
      $this->jsonBody($response)['error'],
    );
  }

  public function testChangeAccessPasswordChangeRequiresPasswordFields(): void
  {
    $response = $this->controller->changeAccessData(
      $this->makeRequest(
        'POST',
        '/changeAccessData',
        [
          'loginname' => 'john',
          'email' => 'john@example.com',
          'oldPassword' => 'secret',
          'changePassword' => true,
        ],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(410, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.missingFields',
      $this->jsonBody($response)['error'],
    );
  }

  public function testChangeAccessUnknownUserReturns404(): void
  {
    $response = $this->controller->changeAccessData(
      $this->makeRequest(
        'POST',
        '/changeAccessData',
        ['loginname' => 'ghost', 'email' => 'ghost@example.com', 'oldPassword' => 'x'],
        [],
        $this->makeToken(['loginid' => 999]),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(404, $response->getStatusCode());
    $this->assertSame('backend.error.notFound.userNotFound', $this->jsonBody($response)['error']);
  }

  public function testChangeAccessWrongOldPasswordReturns411(): void
  {
    $response = $this->controller->changeAccessData(
      $this->makeRequest(
        'POST',
        '/changeAccessData',
        ['loginname' => 'john', 'email' => 'john@example.com', 'oldPassword' => 'falsch'],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(411, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertSame('backend.error.auth.oldPasswordWrong', $body['error']);
    // S-06: nie das Rohtext-Passwort im Body.
    $this->assertStringNotContainsString('falsch', (string) json_encode($body));
  }

  public function testChangeAccessRejectsTakenEmail(): void
  {
    $hash = password_hash('other', PASSWORD_BCRYPT);
    $this->pdo->exec(
      "INSERT INTO authentification (id, loginname, password) VALUES (2, 'jane', '$hash')",
    );
    $this->pdo->exec(
      "INSERT INTO users (userid, loginid, name, email) VALUES (2, 2, 'Jane', 'jane@example.com')",
    );

    $response = $this->controller->changeAccessData(
      $this->makeRequest(
        'POST',
        '/changeAccessData',
        ['loginname' => 'john', 'email' => 'jane@example.com', 'oldPassword' => 'secret'],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(411, $response->getStatusCode());
    $this->assertSame('backend.error.conflict.emailTaken', $this->jsonBody($response)['message']);
  }

  public function testChangeAccessRejectsPasswordMismatch(): void
  {
    $response = $this->controller->changeAccessData(
      $this->makeRequest(
        'POST',
        '/changeAccessData',
        [
          'loginname' => 'john',
          'email' => 'john@example.com',
          'oldPassword' => 'secret',
          'changePassword' => true,
          'password' => 'neu',
          'password2' => 'anders',
        ],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      'backend.error.validation.passwordMismatch',
      $this->jsonBody($response)['message'],
    );
  }

  public function testChangeAccessSucceedsWithPasswordChange(): void
  {
    $response = $this->controller->changeAccessData(
      $this->makeRequest(
        'POST',
        '/changeAccessData',
        [
          'loginname' => 'john.neu',
          'email' => 'john.neu@example.org',
          'oldPassword' => 'secret',
          'changePassword' => true,
          'password' => 'ganz-neu',
          'password2' => 'ganz-neu',
        ],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);
    $this->assertSame('john.neu', $body['user']['loginname']);

    $auth = $this->pdo
      ->query('SELECT loginname, password FROM authentification WHERE id = 1')
      ->fetch();
    $this->assertSame('john.neu', $auth['loginname']);
    $this->assertTrue(password_verify('ganz-neu', $auth['password']));
    $email = $this->pdo->query('SELECT email FROM users WHERE loginid = 1')->fetchColumn();
    $this->assertSame('john.neu@example.org', $email);
  }

  public function testChangeAccessSucceedsWithoutPasswordChange(): void
  {
    $response = $this->controller->changeAccessData(
      $this->makeRequest(
        'POST',
        '/changeAccessData',
        ['loginname' => 'john', 'email' => 'john2@example.org', 'oldPassword' => 'secret'],
        [],
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );

    $this->assertSame(200, $response->getStatusCode());
    $this->assertTrue($this->jsonBody($response)['success']);

    // Passwort bleibt unangetastet, weil changePassword nicht gesetzt ist.
    $hash = $this->pdo->query('SELECT password FROM authentification WHERE id = 1')->fetchColumn();
    $this->assertTrue(password_verify('secret', $hash));
  }

  /* ---------------------------------------------------------------------
   * S-08: Audit-Log-Integration (login, logout, password_change)
   * ------------------------------------------------------------------- */

  private function auditRows(): array
  {
    return $this->pdo->query('SELECT * FROM audit_log ORDER BY id')->fetchAll();
  }

  public function testLoginSuccessWritesAuditLogRow(): void
  {
    [$response, $logged] = $this->captureErrorLog(
      fn() => $this->controller->login(
        $this->jsonRequest(['loginname' => 'john', 'password' => 'secret']),
        $this->makeResponse(),
      ),
    );

    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame('John Doe', $this->jsonBody($response)['name']);

    $rows = $this->auditRows();
    $this->assertCount(1, $rows);
    $this->assertSame('login', $rows[0]['action']);
    $this->assertSame(1, (int) $rows[0]['loginid']);

    // Einheitliche JSON-Zeile mit gleichem Payload.
    $this->assertStringContainsString('"action":"login"', $logged);
    $this->assertStringContainsString('"loginid":1', $logged);
  }

  public function testFailedLoginsWriteAuditLogReasonWithoutPassword(): void
  {
    [$unknown, $loggedUnknown] = $this->captureErrorLog(
      fn() => $this->controller->login(
        $this->jsonRequest(['loginname' => 'ghost', 'password' => 'x']),
        $this->makeResponse(),
      ),
    );
    [$wrong, $loggedWrong] = $this->captureErrorLog(
      fn() => $this->controller->login(
        $this->jsonRequest(['loginname' => 'john', 'password' => 'falsch']),
        $this->makeResponse(),
      ),
    );

    $this->assertSame(404, $unknown->getStatusCode());
    $this->assertSame(401, $wrong->getStatusCode());

    $rows = $this->auditRows();
    $this->assertCount(2, $rows);

    // Unbekannter Loginname → loginid NULL (nur Hash/Grund, kein Klartext).
    $this->assertSame('login', $rows[0]['action']);
    $this->assertNull($rows[0]['loginid']);
    $this->assertSame('unknown_user', json_decode((string) $rows[0]['meta'], true)['reason']);

    // Bekanntes Konto mit falschem Passwort → loginid gesetzt, Grund im Meta.
    $this->assertSame('login', $rows[1]['action']);
    $this->assertSame(1, (int) $rows[1]['loginid']);
    $this->assertSame('wrong_password', json_decode((string) $rows[1]['meta'], true)['reason']);

    // Das Passwort taucht weder in der DB-Zeile noch im Log auf (PII-Allowlist).
    $everything = (string) $rows[1]['meta'] . $loggedUnknown . $loggedWrong;
    $this->assertStringNotContainsString('falsch', $everything);
    $this->assertStringNotContainsString('"password"', $everything);
  }

  public function testLogoutWritesAuditLogRow(): void
  {
    $this->captureErrorLog(function (): void {
      $response = $this->controller->logout(
        $this->makeRequest('POST', '/logout', [], [], $this->makeToken()),
        $this->makeResponse(),
      );
      $this->assertSame(200, $response->getStatusCode());
    });

    $rows = $this->auditRows();
    $this->assertCount(1, $rows);
    $this->assertSame('logout', $rows[0]['action']);
    $this->assertSame(1, (int) $rows[0]['loginid']);
    $this->assertNull($rows[0]['meta']);
  }

  public function testPasswordChangeWritesAuditLogRow(): void
  {
    $this->captureErrorLog(function (): void {
      $response = $this->controller->changeAccessData(
        $this->makeRequest(
          'POST',
          '/changeAccessData',
          [
            'loginname' => 'john.neu',
            'email' => 'john.neu@example.org',
            'oldPassword' => 'secret',
            'changePassword' => true,
            'password' => 'ganz-neu',
            'password2' => 'ganz-neu',
          ],
          [],
          $this->makeToken(),
        ),
        $this->makeResponse(),
      );
      $this->assertSame(200, $response->getStatusCode());
    });

    $rows = $this->auditRows();
    $this->assertCount(1, $rows);
    $this->assertSame('password_change', $rows[0]['action']);
    $this->assertSame(1, (int) $rows[0]['loginid']);
    $this->assertSame('profile', json_decode((string) $rows[0]['meta'], true)['via']);

    // Kein PII im Meta (weder Passwörter noch E-Mail).
    $this->assertStringNotContainsString('ganz-neu', (string) $rows[0]['meta']);
    $this->assertStringNotContainsString('john.neu@example.org', (string) $rows[0]['meta']);
  }

  public function testLoginStillSucceedsWhenAuditLogWriteFails(): void
  {
    // DB-Failure im AuditLogger darf den Haupt-Flow nie brechen (S-08).
    $this->pdo->exec('DROP TABLE audit_log');

    [$response, $logged] = $this->captureErrorLog(
      fn() => $this->controller->login(
        $this->jsonRequest(['loginname' => 'john', 'password' => 'secret']),
        $this->makeResponse(),
      ),
    );

    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame('John Doe', $this->jsonBody($response)['name']);
    $this->assertStringContainsString('[AuditLogger] insert failed', $logged);
  }
}
