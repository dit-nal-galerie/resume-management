<?php

declare(strict_types=1);

use App\Config\AppFactory;
use PHPUnit\Framework\TestCase;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Slim\Exception\HttpException;
use Slim\Psr7\Factory\ServerRequestFactory;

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
