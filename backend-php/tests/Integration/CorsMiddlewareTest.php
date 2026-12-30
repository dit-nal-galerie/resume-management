<?php

declare(strict_types=1);

use App\Middleware\CorsMiddleware;
use PHPUnit\Framework\TestCase;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\RequestHandlerInterface;
use Slim\Psr7\Factory\ServerRequestFactory;

final class CorsMiddlewareTest extends TestCase
{
  public function testOptionsPreflightAllowsExpectedSessionHeaderForConfiguredOrigin(): void
  {
    $origin = 'https://app.example.test';
    $request = (new ServerRequestFactory())
      ->createServerRequest('OPTIONS', '/me/education')
      ->withHeader('Origin', $origin)
      ->withHeader('Access-Control-Request-Method', 'POST')
      ->withHeader('Access-Control-Request-Headers', 'content-type,x-expected-session-id');
    $handler = new class implements RequestHandlerInterface {
      public function handle(ServerRequestInterface $request): ResponseInterface
      {
        throw new RuntimeException('Preflight must not dispatch to the application handler');
      }
    };

    $response = (new CorsMiddleware([$origin]))->process($request, $handler);

    self::assertSame(200, $response->getStatusCode());
    self::assertSame($origin, $response->getHeaderLine('Access-Control-Allow-Origin'));
    self::assertStringContainsString(
      'X-Expected-Session-Id',
      $response->getHeaderLine('Access-Control-Allow-Headers'),
    );
    self::assertStringContainsString(
      'OPTIONS',
      $response->getHeaderLine('Access-Control-Allow-Methods'),
    );
  }
}
