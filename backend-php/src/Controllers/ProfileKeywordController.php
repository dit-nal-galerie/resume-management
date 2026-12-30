<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Config\DB;
use App\Services\AuthService;
use App\Services\ProfileKeywordService;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class ProfileKeywordController
{
  public function __construct(private ?ProfileKeywordService $service = null)
  {
    $this->service ??= new ProfileKeywordService(DB::connect());
  }

  public function generate(Request $request, Response $response): Response
  {
    return $this->authenticated($request, $response, function (int $loginid) use (
      $request,
      $response,
    ): Response {
      $data = (array) ($request->getParsedBody() ?? []);
      $limit = $data['limit'] ?? 20;
      if (!is_int($limit) || $limit < 1 || $limit > 20) {
        return $this->json(
          $response,
          ['success' => false, 'error' => 'backend.error.validation.invalidKeywords'],
          400,
        );
      }
      try {
        return $this->json($response, [
          'success' => true,
          'keywords' => $this->service->generate($loginid, $limit),
        ]);
      } catch (\OutOfBoundsException) {
        return $this->json(
          $response,
          ['success' => false, 'error' => 'backend.error.notFound.userNotFound'],
          404,
        );
      }
    });
  }

  public function save(Request $request, Response $response): Response
  {
    return $this->authenticated($request, $response, function (int $loginid) use (
      $request,
      $response,
    ): Response {
      $data = (array) ($request->getParsedBody() ?? []);
      if (
        !isset($data['keywords']) ||
        !is_array($data['keywords']) ||
        !array_is_list($data['keywords'])
      ) {
        return $this->json(
          $response,
          ['success' => false, 'error' => 'backend.error.validation.invalidKeywords'],
          400,
        );
      }
      try {
        return $this->json($response, [
          'success' => true,
          'keywords' => $this->service->save($loginid, $data['keywords']),
        ]);
      } catch (\InvalidArgumentException) {
        return $this->json(
          $response,
          ['success' => false, 'error' => 'backend.error.validation.invalidKeywords'],
          400,
        );
      } catch (\OutOfBoundsException) {
        return $this->json(
          $response,
          ['success' => false, 'error' => 'backend.error.notFound.userNotFound'],
          404,
        );
      }
    });
  }

  private function authenticated(
    Request $request,
    Response $response,
    callable $operation,
  ): Response {
    $loginid = AuthService::getUserIdFromToken($request);
    return $loginid === null
      ? $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      )
      : $operation($loginid);
  }

  private function json(Response $response, array $data, int $status = 200): Response
  {
    $response->getBody()->write((string) json_encode($data));
    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }
}
