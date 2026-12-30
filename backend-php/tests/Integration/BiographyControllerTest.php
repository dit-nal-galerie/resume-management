<?php
declare(strict_types=1);

use App\Controllers\BiographyController;
use App\Services\BiographyService;
use PHPUnit\Framework\TestCase;

final class BiographyControllerTest extends TestCase
{
  use TestHelpers;
  private PDO $db;
  private BiographyController $controller;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec(file_get_contents(__DIR__ . '/../schema.sql'));
    $this->db->exec(
      "INSERT INTO authentification (id, loginname, password) VALUES (1, 'a', 'x'), (2, 'b', 'x')",
    );
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (10, 1), (20, 2)');
    $this->controller = new BiographyController(new BiographyService($this->db));
  }

  private function callApi(
    string $method,
    string $type,
    array $body = [],
    ?int $id = null,
    ?string $token = null,
    ?string $expectedSid = null,
  ): \Psr\Http\Message\ResponseInterface {
    $args = ['type' => $type];
    if ($id !== null) {
      $args['id'] = (string) $id;
    }
    $request = $this->makeRequest($method, '/me/' . $type, $body, [], $token);
    if ($expectedSid !== null) {
      $request = $request->withHeader('X-Expected-Session-Id', $expectedSid);
    }
    return $this->controller->handle($request, $this->makeResponse(), $args);
  }

  public function testSessionGuardCoversCreateUpdateAndDeleteForBothCareerTypes(): void
  {
    foreach (['education', 'experience'] as $type) {
      $fields =
        $type === 'education'
          ? [
            'category' => 'Studium',
            'institution' => 'Uni',
            'field_of_study' => 'Math',
            'qualification' => 'MSc',
          ]
          : [
            'category' => 'Arbeit',
            'employer' => 'ACME',
            'position' => 'Dev',
            'responsibilities' => 'Code',
          ];
      $body = $fields + ['start_date' => '2020-01-01', 'end_date' => null];
      $sid = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
      $token = $this->makeToken(['sid' => $sid]);

      $mismatch = $this->callApi('POST', $type, $body, null, $token, str_repeat('x', 43));
      self::assertSame(409, $mismatch->getStatusCode());
      self::assertSame(
        'backend.error.conflict.sessionChanged',
        $this->jsonBody($mismatch)['error'],
      );
      self::assertSame(0, (int) $this->db->query("SELECT COUNT(*) FROM user_$type")->fetchColumn());

      $created = $this->callApi('POST', $type, $body, null, $token, $sid);
      self::assertSame(201, $created->getStatusCode());
      $id = (int) $this->jsonBody($created)['entry']['id'];
      self::assertSame(
        409,
        $this->callApi('PUT', $type, $body, $id, $token, str_repeat('x', 43))->getStatusCode(),
      );
      self::assertSame(
        409,
        $this->callApi('DELETE', $type, [], $id, $token, str_repeat('x', 43))->getStatusCode(),
      );
      self::assertSame(
        200,
        $this->callApi('PUT', $type, $body, $id, $token, $sid)->getStatusCode(),
      );
      self::assertSame(
        200,
        $this->callApi('DELETE', $type, [], $id, $token, $sid)->getStatusCode(),
      );

      // Legacy token and omitted header preserve the existing endpoint contract.
      $legacy = $this->makeToken();
      $legacyEntry = $this->callApi('POST', $type, $body, null, $legacy);
      self::assertSame(201, $legacyEntry->getStatusCode());
      $legacyId = (int) $this->jsonBody($legacyEntry)['entry']['id'];
      self::assertSame(
        200,
        $this->callApi('PUT', $type, $body, $legacyId, $legacy)->getStatusCode(),
      );
      self::assertSame(
        200,
        $this->callApi('DELETE', $type, [], $legacyId, $legacy)->getStatusCode(),
      );
    }
  }

  public function testCrudAndOwnershipForBothTypes(): void
  {
    foreach (
      [
        'education' => [
          'category' => 'Studium',
          'institution' => 'Uni',
          'field_of_study' => 'Math',
          'qualification' => 'MSc',
        ],
        'experience' => [
          'category' => 'Arbeit',
          'employer' => 'ACME',
          'position' => 'Dev',
          'responsibilities' => 'Code',
        ],
      ]
      as $type => $fields
    ) {
      $body = $fields + ['start_date' => '2020-02-29', 'end_date' => null, 'userid' => 20];
      self::assertSame(401, $this->callApi('GET', $type)->getStatusCode());
      $created = $this->callApi('POST', $type, $body, null, $this->makeToken());
      self::assertSame(201, $created->getStatusCode());
      $id = (int) $this->jsonBody($created)['entry']['id'];
      self::assertSame(
        10,
        (int) $this->db->query("SELECT userid FROM user_$type WHERE id = $id")->fetchColumn(),
      );
      self::assertCount(
        1,
        $this->jsonBody($this->callApi('GET', $type, [], null, $this->makeToken()))['entries'],
      );
      self::assertSame(
        200,
        $this->callApi('GET', $type, [], $id, $this->makeToken())->getStatusCode(),
      );
      $other = $this->makeToken(['loginid' => 2]);
      foreach (['GET', 'PUT', 'DELETE'] as $method) {
        self::assertSame(404, $this->callApi($method, $type, $body, $id, $other)->getStatusCode());
      }
      $body['end_date'] = '2021-01-01';
      self::assertSame(
        200,
        $this->callApi('PUT', $type, $body, $id, $this->makeToken())->getStatusCode(),
      );
      self::assertSame(
        200,
        $this->callApi('DELETE', $type, [], $id, $this->makeToken())->getStatusCode(),
      );
      self::assertSame(
        404,
        $this->callApi('GET', $type, [], $id, $this->makeToken())->getStatusCode(),
      );
    }
  }

  public function testInvalidFieldsAndPeriods(): void
  {
    $base = [
      'institution' => 'Uni',
      'field_of_study' => 'Math',
      'qualification' => 'MSc',
      'category' => 'Studium',
      'start_date' => '2020-01-01',
    ];
    foreach (
      [
        ['start_date' => '2021-02-29'],
        ['start_date' => '2020-1-01'],
        ['end_date' => '2019-12-31'],
        ['institution' => str_repeat('ä', 256)],
        ['qualification' => ' '],
        ['end_date' => ''],
        ['category' => 'Arbeit'],
      ]
      as $invalid
    ) {
      self::assertSame(
        400,
        $this->callApi(
          'POST',
          'education',
          array_replace($base, $invalid),
          null,
          $this->makeToken(),
        )->getStatusCode(),
      );
    }
  }

  public function testRegisteredCareerRoutesRequireExpectedJwtIdentityBeforeCrud(): void
  {
    $container = new class ($this->controller) implements \Psr\Container\ContainerInterface {
      public function __construct(private BiographyController $controller) {}
      public function get(string $id): mixed
      {
        if ($id === BiographyController::class) {
          return $this->controller;
        }
        throw new RuntimeException('Unexpected container entry: ' . $id);
      }
      public function has(string $id): bool
      {
        return $id === BiographyController::class;
      }
    };
    $app = \Slim\Factory\AppFactory::create(null, $container);
    $register = require __DIR__ . '/../../src/Routes/api.php';
    $register($app);
    $app->addRoutingMiddleware();
    $app->addErrorMiddleware(false, false, false);
    $token = $this->makeToken();
    $dispatch = fn(string $method, string $path, ?string $expected) => $app->handle(
      $this->makeRequest($method, $path, [], [], $token)->withHeader(
        'X-Expected-Login-Id',
        $expected ?? '',
      ),
    );

    foreach (
      [
        'GET /me/education',
        'POST /me/education',
        'GET /me/education/1',
        'PUT /me/education/1',
        'DELETE /me/education/1',
      ]
      as $route
    ) {
      [$method, $path] = explode(' ', $route, 2);
      self::assertSame(
        400,
        $dispatch($method, $path, null)->getStatusCode(),
        "missing header: $route",
      );
      self::assertSame(409, $dispatch($method, $path, '2')->getStatusCode(), "stale tab: $route");
      self::assertSame(
        400,
        $dispatch($method, $path, '01')->getStatusCode(),
        "malformed header: $route",
      );
    }

    $body = [
      'category' => 'Studium',
      'institution' => 'Uni',
      'field_of_study' => 'Math',
      'qualification' => 'MSc',
      'start_date' => '2020-01-01',
    ];
    $created = $app->handle(
      $this->makeRequest('POST', '/me/education', $body, [], $token)->withHeader(
        'X-Expected-Login-Id',
        '1',
      ),
    );
    self::assertSame(201, $created->getStatusCode());
    self::assertSame(
      0,
      (int) $this->db->query('SELECT COUNT(*) FROM user_education')->fetchColumn() - 1,
    );
  }

  public function testRegisteredRoutesDispatchMethodsAuthAndIsolation(): void
  {
    $container = new class ($this->controller) implements \Psr\Container\ContainerInterface {
      public function __construct(private BiographyController $controller) {}
      public function get(string $id): mixed
      {
        if ($id === BiographyController::class) {
          return $this->controller;
        }
        throw new RuntimeException('Unexpected container entry: ' . $id);
      }
      public function has(string $id): bool
      {
        return $id === BiographyController::class;
      }
    };
    $app = \Slim\Factory\AppFactory::create(null, $container);
    $register = require __DIR__ . '/../../src/Routes/api.php';
    $register($app);
    $app->addRoutingMiddleware();
    $app->addErrorMiddleware(false, false, false);
    $dispatch = fn(
      string $method,
      string $path,
      array $body = [],
      ?string $token = null,
      string $expectedLoginId = '1',
    ) => $app->handle(
      $this->makeRequest($method, $path, $body, [], $token)->withHeader(
        'X-Expected-Login-Id',
        $expectedLoginId,
      ),
    );

    foreach (
      [
        'education' => [
          'category' => 'Weiterbildung',
          'institution' => 'Uni 🎓',
          'field_of_study' => 'Math',
          'qualification' => 'MSc',
        ],
        'experience' => [
          'category' => 'Arbeit',
          'employer' => 'ACME 🚀',
          'position' => 'Dev',
          'responsibilities' => 'Code',
        ],
      ]
      as $type => $fields
    ) {
      $path = '/me/' . $type;
      $body = $fields + ['start_date' => '2020-01-01', 'end_date' => null, 'userid' => 20];
      foreach (
        [
          ['GET', $path],
          ['POST', $path],
          ['GET', "$path/1"],
          ['PUT', "$path/1"],
          ['DELETE', "$path/1"],
        ]
        as [$method, $url]
      ) {
        self::assertSame(401, $dispatch($method, $url, $body)->getStatusCode());
      }
      foreach (
        [['PUT', $path], ['DELETE', $path], ['POST', "$path/1"], ['PATCH', "$path/1"]]
        as [$method, $url]
      ) {
        self::assertSame(405, $dispatch($method, $url, $body, $this->makeToken())->getStatusCode());
      }
      $created = $dispatch('POST', $path, $body, $this->makeToken());
      self::assertSame(201, $created->getStatusCode());
      $entry = $this->jsonBody($created)['entry'];
      $id = $entry['id'];
      self::assertSame(reset($fields), $entry[array_key_first($fields)]);
      self::assertCount(
        1,
        $this->jsonBody($dispatch('GET', $path, [], $this->makeToken()))['entries'],
      );
      self::assertSame(200, $dispatch('GET', "$path/$id", [], $this->makeToken())->getStatusCode());
      $other = $this->makeToken(['loginid' => 2]);
      self::assertSame([], $this->jsonBody($dispatch('GET', $path, [], $other, '2'))['entries']);
      foreach (['GET', 'PUT', 'DELETE'] as $method) {
        self::assertSame(404, $dispatch($method, "$path/$id", $body, $other, '2')->getStatusCode());
      }
      self::assertSame(
        200,
        $dispatch('PUT', "$path/$id", $body, $this->makeToken())->getStatusCode(),
      );
      self::assertSame(
        200,
        $dispatch('DELETE', "$path/$id", [], $this->makeToken())->getStatusCode(),
      );
      self::assertSame(404, $dispatch('GET', "$path/$id", [], $this->makeToken())->getStatusCode());
    }
    self::assertSame(404, $dispatch('GET', '/me/unknown', [], $this->makeToken())->getStatusCode());
  }

  public function testProductionMiddlewareParsesRawJsonForBothBiographyRoutes(): void
  {
    $container = new class ($this->controller) implements \Psr\Container\ContainerInterface {
      public function __construct(private BiographyController $controller) {}

      public function get(string $id): mixed
      {
        if ($id === BiographyController::class) {
          return $this->controller;
        }
        throw new RuntimeException('Unexpected container entry: ' . $id);
      }

      public function has(string $id): bool
      {
        return $id === BiographyController::class;
      }
    };
    $property = new ReflectionProperty(\Slim\Factory\AppFactory::class, 'container');
    $previous = $property->getValue();
    try {
      \Slim\Factory\AppFactory::setContainer($container);
      $app = \App\Config\AppFactory::create(true);
    } finally {
      $property->setValue(null, $previous);
    }

    $send = function (
      string $method,
      string $path,
      string $json,
      ?string $token,
      string $expected = '1',
    ) use ($app) {
      $stream = (new \Slim\Psr7\Factory\StreamFactory())->createStream($json);
      $request = $this->makeRequest($method, $path, [], [], $token)
        ->withHeader('X-Expected-Login-Id', $token === null ? '' : $expected)
        ->withHeader('Content-Type', 'application/json')
        ->withBody($stream);
      self::assertNull($request->getParsedBody());
      return $app->handle($request);
    };

    foreach (
      [
        'education' => [
          'category' => 'Schule',
          'institution' => 'Uni 🎓',
          'field_of_study' => 'Math',
          'qualification' => 'MSc',
        ],
        'experience' => [
          'category' => 'Arbeit',
          'employer' => 'ACME 🚀',
          'position' => 'Dev',
          'responsibilities' => 'Code',
        ],
      ]
      as $type => $fields
    ) {
      $path = '/me/' . $type;
      $body = $fields + ['start_date' => '2020-02-29', 'end_date' => null, 'userid' => 20];
      $json = json_encode($body, JSON_THROW_ON_ERROR);
      self::assertSame(401, $send('POST', $path, $json, null)->getStatusCode());
      self::assertSame(400, $send('POST', $path, '{invalid', $this->makeToken())->getStatusCode());
      $created = $send('POST', $path, $json, $this->makeToken());
      self::assertSame(201, $created->getStatusCode());
      $entry = $this->jsonBody($created)['entry'];
      self::assertSame(reset($fields), $entry[array_key_first($fields)]);
      self::assertSame(
        10,
        (int) $this->db
          ->query("SELECT userid FROM user_$type WHERE id = " . (int) $entry['id'])
          ->fetchColumn(),
      );
      $body['end_date'] = '2021-01-01';
      $updated = $send(
        'PUT',
        $path . '/' . $entry['id'],
        json_encode($body, JSON_THROW_ON_ERROR),
        $this->makeToken(),
      );
      self::assertSame(200, $updated->getStatusCode());
      self::assertSame('2021-01-01', $this->jsonBody($updated)['entry']['end_date']);
      self::assertSame(
        404,
        $send(
          'PUT',
          $path . '/' . $entry['id'],
          $json,
          $this->makeToken(['loginid' => 2]),
          '2',
        )->getStatusCode(),
      );
    }
  }
}
