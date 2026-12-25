<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Services\AuthService;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface as RequestHandler;

/** Reject stale cross-tab career requests before controller or database access. */
final class ExpectedLoginIdMiddleware implements MiddlewareInterface
{
  public function process(Request $request, RequestHandler $handler): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      return $this->error(401, 'backend.error.auth.unauthorized');
    }

    $expected = $request->getHeaderLine('X-Expected-Login-Id');
    if ($expected === '' || !preg_match('/^[1-9][0-9]*$/D', $expected)) {
      return $this->error(400, 'backend.error.auth.expectedLoginIdRequired');
    }
    if (filter_var($expected, FILTER_VALIDATE_INT) === false || (int) $expected !== $loginid) {
      return $this->error(409, 'backend.error.auth.identityChanged');
    }

    return $handler->handle($request);
  }

  private function error(int $status, string $key): Response
  {
    $response = (new \Slim\Psr7\Factory\ResponseFactory())->createResponse($status);
    $response->getBody()->write(json_encode(['success' => false, 'error' => $key]));
    return $response
      ->withHeader('Content-Type', 'application/json')
      ->withHeader('Cache-Control', 'no-store');
  }
}
