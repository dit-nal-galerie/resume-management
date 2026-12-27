<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Config\DB;
use App\Services\AuthService;
use App\Services\SkillConflict;
use App\Services\SkillService;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class SkillController
{
  private SkillService $skills;

  public function __construct(?SkillService $skills = null)
  {
    $this->skills = $skills ?? new SkillService(DB::connect());
  }

  public function list(Request $request, Response $response): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    try {
      return $this->json($response, [
        'success' => true,
        'skills' => $this->skills->listForLogin($loginid),
      ]);
    } catch (\OutOfBoundsException) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
  }

  public function create(Request $request, Response $response): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    $body = $request->getParsedBody();
    if (!is_array($body)) {
      return $this->invalid($response);
    }
    $name = $body['skillName'] ?? null;
    $level = $body['level'] ?? 1;
    $order = $body['displayOrder'] ?? 0;
    if (
      !is_string($name) ||
      trim($name) === '' ||
      mb_strlen($name) > 100 ||
      !is_int($level) ||
      $level < 1 ||
      $level > 5 ||
      !is_int($order) ||
      $order < 0
    ) {
      return $this->invalid($response);
    }
    try {
      $skill = $this->skills->add($loginid, $name, $level, $order);
      return $this->json($response, ['success' => true, 'skill' => $skill], 201);
    } catch (SkillConflict) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.conflict.skillExists'],
        409,
      );
    } catch (\InvalidArgumentException) {
      return $this->invalid($response);
    } catch (\OutOfBoundsException) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
  }

  public function delete(Request $request, Response $response, array $args): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    $rawId = $args['id'] ?? '';
    if (
      !is_string($rawId) ||
      !preg_match('/^[1-9][0-9]*$/D', $rawId) ||
      filter_var($rawId, FILTER_VALIDATE_INT) === false
    ) {
      return $this->invalid($response);
    }
    try {
      if (!$this->skills->delete($loginid, (int) $rawId)) {
        return $this->json(
          $response,
          ['success' => false, 'error' => 'backend.error.notFound.skillNotFound'],
          404,
        );
      }
      return $this->json($response, ['success' => true]);
    } catch (\OutOfBoundsException) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
  }

  private function invalid(Response $response): Response
  {
    return $this->json(
      $response,
      ['success' => false, 'error' => 'backend.error.validation.invalidSkill'],
      400,
    );
  }

  private function json(Response $response, array $data, int $status = 200): Response
  {
    $response->getBody()->write((string) json_encode($data));
    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }
}
