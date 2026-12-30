<?php
namespace App\Controllers;

use App\Config\DB;
use App\Services\AuthService;
use App\Services\BiographyService;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

class BiographyController
{
  private BiographyService $service;

  public function __construct(?BiographyService $service = null)
  {
    $this->service = $service ?? new BiographyService(DB::connect());
  }

  public function handle(Request $request, Response $response, array $args): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if (!$loginid) {
      return $this->error($response, 'backend.error.auth.unauthorized', 401);
    }
    if (
      in_array($request->getMethod(), ['POST', 'PUT', 'DELETE'], true) &&
      !AuthService::expectedSessionMatches($request)
    ) {
      return $this->error($response, 'backend.error.conflict.sessionChanged', 409);
    }
    $type = $args['type'];
    $id = $args['id'] ?? null;
    if ($id !== null && (!ctype_digit((string) $id) || (int) $id < 1)) {
      return $this->error($response, 'backend.error.validation.invalidId', 400);
    }
    $method = $request->getMethod();
    if ($method === 'GET') {
      if ($id === null) {
        return $this->json($response, [
          'success' => true,
          'entries' => $this->service->list($type, (int) $loginid),
        ]);
      }
      $entry = $this->service->get($type, (int) $loginid, (int) $id);
      return $entry
        ? $this->json($response, ['success' => true, 'entry' => $entry])
        : $this->notFound($response);
    }
    if ($method === 'DELETE') {
      return $this->service->delete($type, (int) $loginid, (int) $id)
        ? $this->json($response, ['success' => true])
        : $this->notFound($response);
    }
    $body = $request->getParsedBody();
    $data = is_array($body) ? $this->service->validate($type, $body) : null;
    if ($data === null) {
      return $this->error($response, 'backend.error.validation.invalidBiographyEntry', 400);
    }
    $entry =
      $id === null
        ? $this->service->create($type, (int) $loginid, $data)
        : $this->service->update($type, (int) $loginid, (int) $id, $data);
    return $entry
      ? $this->json($response, ['success' => true, 'entry' => $entry], $id === null ? 201 : 200)
      : $this->notFound($response);
  }

  private function notFound(Response $response): Response
  {
    return $this->error($response, 'backend.error.notFound.biographyEntryNotFound', 404);
  }

  private function error(Response $response, string $error, int $status): Response
  {
    return $this->json($response, ['success' => false, 'error' => $error], $status);
  }

  private function json(Response $response, array $payload, int $status = 200): Response
  {
    $response->getBody()->write(json_encode($payload));
    return $response
      ->withStatus($status)
      ->withHeader('Content-Type', 'application/json')
      ->withHeader('Cache-Control', 'private, no-store');
  }
}
