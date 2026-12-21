<?php

declare(strict_types=1);

use App\Config\AppFactory;
use App\Middleware\JsonErrorHandler;
use PHPUnit\Framework\TestCase;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Slim\Exception\HttpException;
use Slim\Psr7\Factory\ServerRequestFactory;
use Slim\Psr7\Factory\ResponseFactory;

/**
 * S-06: JsonErrorHandler – alle nicht abgefangenen Ausnahmen werden zu
 * {"success":false,"error":"<i18n-Key>"} ohne Stacktrace/PII.
 *
 * AppFactory::create(true) = Produktion (displayErrorDetails aus), damit
 * garantiert ist, dass selbst dort nie Details im Body landen.
 */
class JsonErrorHandlerTest extends TestCase
{
  private function request(string $method, string $path): ServerRequestInterface
  {
    $request = (new ServerRequestFactory())->createServerRequest($method, $path);

    return $request->withHeader('Origin', 'http://localhost:3000');
  }

  private function assertJsonError(ResponseInterface $response, int $status, string $key): array
  {
    $this->assertSame($status, $response->getStatusCode());
    $this->assertTrue($response->hasHeader('Content-Type'));
    $this->assertStringContainsString('application/json', $response->getHeaderLine('Content-Type'));

    $body = (string) $response->getBody();
    $decoded = json_decode($body, true);
    $this->assertIsArray($decoded, 'Body ist kein JSON: ' . $body);
    $this->assertFalse($decoded['success'] ?? null);
    $this->assertSame($key, $decoded['error'] ?? null);

    return $decoded;
  }

  public function testUnknownRouteResponds404WithRouteKey(): void
  {
    $app = AppFactory::create(true);

    $response = $app->handle($this->request('GET', '/definitely-not-a-route'));

    $this->assertJsonError($response, 404, 'backend.error.notFound.route');
  }

  public function testWrongMethodResponds405WithMethodNotAllowedKey(): void
  {
    $app = AppFactory::create(true);

    // /health ist nur als GET registriert -> POST ist nicht erlaubt.
    $response = $app->handle($this->request('POST', '/health'));

    $this->assertJsonError($response, 405, 'backend.error.methodNotAllowed');
  }

  public function testThrowingRouteResponds500WithoutStacktraceOrDetails(): void
  {
    $app = AppFactory::create(true);
    $app->get('/s06-boom', function () {
      throw new RuntimeException('secret-detail-boom');
    });

    $response = $app->handle($this->request('GET', '/s06-boom'));
    $body = (string) $response->getBody();

    $this->assertJsonError($response, 500, 'backend.error.internal');
    // Keine Details/PII im Body – egal ob displayErrorDetails an wäre.
    $this->assertStringNotContainsString('secret-detail-boom', $body);
    $this->assertStringNotContainsString('RuntimeException', $body);
    $this->assertStringNotContainsString('Trace', $body);
    $this->assertStringNotContainsString('#0 ', $body);
    $this->assertStringNotContainsString('.php', $body);
  }

  public function testLogOmitsExceptionMessageAndTraceArguments(): void
  {
    $logFile = tempnam(sys_get_temp_dir(), 'error-handler-test-');
    $this->assertNotFalse($logFile);
    $previousLog = ini_get('error_log');
    $previousIgnoreArgs = ini_get('zend.exception_ignore_args');
    ini_set('error_log', $logFile);
    ini_set('zend.exception_ignore_args', '0');

    try {
      try {
        (static function (string $sensitiveArgument): void {
          throw new RuntimeException('sensitive-exception-message');
        })('sensitive-trace-argument');
      } catch (RuntimeException $exception) {
        $this->assertSame('sensitive-trace-argument', $exception->getTrace()[0]['args'][0]);
        $handler = new JsonErrorHandler(new ResponseFactory());
        $response = $handler($this->request('GET', '/'), $exception, true, true, true);
      }

      $log = file_get_contents($logFile);
      $this->assertIsString($log);
      $this->assertStringContainsString('500 RuntimeException', $log);
      $this->assertStringNotContainsString('JsonErrorHandlerTest.php', $log);
      $this->assertStringNotContainsString('#0', $log);
      $this->assertStringNotContainsString('sensitive-exception-message', $log);
      $this->assertStringNotContainsString('sensitive-trace-argument', $log);
      $this->assertJsonError($response, 500, 'backend.error.internal');
    } finally {
      ini_set('error_log', (string) $previousLog);
      ini_set('zend.exception_ignore_args', (string) $previousIgnoreArgs);
      unlink($logFile);
    }
  }

  public function testErrorResponsesCarryCorsHeaders(): void
  {
    // Fehler laufen durch den JsonErrorHandler – der Cors-Layer (äußerste
    // Schicht) muss sie trotzdem dekorieren, sonst kann das Frontend
    // cross-origin den Fehler-Key nicht lesen.
    $app = AppFactory::create(true);

    $response = $app->handle($this->request('GET', '/definitely-not-a-route'));

    $this->assertTrue($response->hasHeader('Access-Control-Allow-Origin'));
    $this->assertNotSame('', $response->getHeaderLine('Access-Control-Allow-Origin'));
  }

  public function testHttpExceptionCarriesStatusAndMappedKey(): void
  {
    // Slim-HttpExceptions tragen den Status im Code: jeder Zweig von
    // classify()/keyForStatus() (0 → 400, 401, 403, 429 → badRequest,
    // ≥500 → internal) muss den passenden Key liefern – ohne Details.
    $cases = [
      [0, 400, 'backend.error.validation.badRequest'],
      [401, 401, 'backend.error.auth.unauthorized'],
      [403, 403, 'backend.error.auth.noPermission'],
      [429, 429, 'backend.error.validation.badRequest'],
      [503, 503, 'backend.error.internal'],
    ];

    foreach ($cases as [$code, $status, $key]) {
      $app = AppFactory::create(true);
      $app->get('/s06-http-exception', function ($request) use ($code) {
        throw new HttpException($request, 'secret-http-detail', $code);
      });

      $response = $app->handle($this->request('GET', '/s06-http-exception'));
      $body = (string) $response->getBody();

      $this->assertJsonError($response, $status, $key);
      $this->assertStringNotContainsString('secret-http-detail', $body);
    }
  }
}
