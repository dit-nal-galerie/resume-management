<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Config\DB;
use App\Services\AuthService;
use App\Services\SkillListService;
use App\Services\SkillListNameConflict;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

/** HTTP validation and response mapping for categorized skill lists. */
final class SkillListController
{
  private SkillListService $service;

  public function __construct(?SkillListService $service = null)
  {
    $this->service = $service ?? new SkillListService(DB::connect());
  }

  public function lists(Request $request, Response $response): Response
  {
    return $this->authenticated(
      $request,
      $response,
      fn(int $loginid) => $this->json($response, [
        'success' => true,
        'lists' => $this->service->lists($loginid),
      ]),
    );
  }

  /**
   * Contract: GET returns {success, preferences: {category: boolean}} for all five fixed
   * categories; PUT accepts {category, showLevel} and returns {success, preference}.
   * Missing rows use defaults: true except other=false. The stored category preference,
   * never skill_items.show_level, is the visibility source of truth.
   */
  public function levelPreferences(Request $request, Response $response): Response
  {
    return $this->authenticated(
      $request,
      $response,
      fn(int $loginid) => $this->json($response, [
        'success' => true,
        'preferences' => $this->service->levelPreferences($loginid),
      ]),
    );
  }

  public function updateLevelPreference(Request $request, Response $response): Response
  {
    $data = (array) $request->getParsedBody();
    if (
      !SkillListService::validCategory($data['category'] ?? null) ||
      !isset($data['showLevel']) ||
      !is_bool($data['showLevel'])
    ) {
      return $this->invalid($response);
    }
    return $this->authenticated(
      $request,
      $response,
      fn(int $loginid) => $this->json($response, [
        'success' => true,
        'preference' => $this->service->setLevelPreference(
          $loginid,
          $data['category'],
          $data['showLevel'],
        ),
      ]),
    );
  }

  public function createList(Request $request, Response $response): Response
  {
    $data = (array) $request->getParsedBody();
    if (!$this->validList($data)) {
      return $this->invalid($response);
    }
    return $this->authenticated(
      $request,
      $response,
      fn(int $loginid) => $this->json(
        $response,
        [
          'success' => true,
          'list' => $this->service->createList(
            $loginid,
            $data['category'],
            $data['title'] ?? null,
            $data['displayOrder'] ?? 0,
          ),
        ],
        201,
      ),
    );
  }

  public function updateList(Request $request, Response $response, array $args): Response
  {
    $data = (array) $request->getParsedBody();
    if (!$this->validList($data) || !($id = $this->id($args))) {
      return $this->invalid($response);
    }
    return $this->authenticated($request, $response, function (int $loginid) use (
      $response,
      $id,
      $data,
    ): Response {
      try {
        if (
          !$this->service->updateList(
            $loginid,
            $id,
            $data['category'],
            $data['title'] ?? null,
            $data['displayOrder'] ?? 0,
          )
        ) {
          return $this->notFound($response);
        }
      } catch (\InvalidArgumentException) {
        return $this->invalid($response);
      } catch (SkillListNameConflict) {
        return $this->conflict($response);
      }
      return $this->json($response, ['success' => true]);
    });
  }

  public function deleteList(Request $request, Response $response, array $args): Response
  {
    $id = $this->id($args);
    if ($id === null) {
      return $this->invalid($response);
    }
    return $this->authenticated(
      $request,
      $response,
      fn(int $loginid) => $this->service->deleteList($loginid, $id)
        ? $this->json($response, ['success' => true])
        : $this->notFound($response),
    );
  }

  public function items(Request $request, Response $response, array $args): Response
  {
    $listId = $this->id($args);
    if ($listId === null) {
      return $this->invalid($response);
    }
    return $this->authenticated($request, $response, function (int $loginid) use (
      $response,
      $listId,
    ): Response {
      try {
        return $this->json($response, [
          'success' => true,
          'items' => $this->service->items($loginid, $listId),
        ]);
      } catch (\OutOfBoundsException) {
        return $this->notFound($response);
      } catch (\InvalidArgumentException) {
        return $this->invalid($response);
      } catch (SkillListNameConflict) {
        return $this->conflict($response);
      }
    });
  }

  public function addItems(Request $request, Response $response, array $args): Response
  {
    $listId = $this->id($args);
    $data = (array) $request->getParsedBody();
    $rawItems = isset($data['items']) ? $data['items'] : [$data];
    if (
      $listId === null ||
      !is_array($rawItems) ||
      !array_is_list($rawItems) ||
      count($rawItems) < 1 ||
      count($rawItems) > 100
    ) {
      return $this->invalid($response);
    }
    $items = [];
    foreach ($rawItems as $index => $raw) {
      if (!is_array($raw) || !$this->validItem($raw)) {
        return $this->invalid($response);
      }
      $items[] = [
        'name' => trim($raw['name']),
        'level' => $raw['level'] ?? null,
        'showLevel' => $raw['showLevel'] ?? false,
        'displayOrder' => $raw['displayOrder'] ?? $index,
      ];
    }
    return $this->authenticated($request, $response, function (int $loginid) use (
      $response,
      $listId,
      $items,
    ): Response {
      try {
        return $this->json(
          $response,
          ['success' => true, 'items' => $this->service->addItems($loginid, $listId, $items)],
          201,
        );
      } catch (\OutOfBoundsException) {
        return $this->notFound($response);
      } catch (\InvalidArgumentException) {
        return $this->invalid($response);
      } catch (SkillListNameConflict) {
        return $this->conflict($response);
      }
    });
  }

  public function updateItem(Request $request, Response $response, array $args): Response
  {
    $id = $this->id($args);
    $data = (array) $request->getParsedBody();
    if ($id === null || !$this->validItem($data)) {
      return $this->invalid($response);
    }
    $item = [
      'name' => trim($data['name']),
      'level' => $data['level'] ?? null,
      'showLevel' => $data['showLevel'] ?? false,
      'displayOrder' => $data['displayOrder'] ?? 0,
    ];
    return $this->authenticated($request, $response, function (int $loginid) use (
      $response,
      $id,
      $item,
    ): Response {
      try {
        return $this->service->updateItem($loginid, $id, $item)
          ? $this->json($response, ['success' => true])
          : $this->notFound($response);
      } catch (\InvalidArgumentException) {
        return $this->invalid($response);
      } catch (SkillListNameConflict) {
        return $this->conflict($response);
      }
    });
  }

  public function deleteItem(Request $request, Response $response, array $args): Response
  {
    $id = $this->id($args);
    if ($id === null) {
      return $this->invalid($response);
    }
    return $this->authenticated(
      $request,
      $response,
      fn(int $loginid) => $this->service->deleteItem($loginid, $id)
        ? $this->json($response, ['success' => true])
        : $this->notFound($response),
    );
  }

  private function validList(array $data): bool
  {
    return SkillListService::validCategory($data['category'] ?? null) &&
      (!array_key_exists('title', $data) ||
        $data['title'] === null ||
        ($data['category'] === 'technical' &&
          is_string($data['title']) &&
          trim($data['title']) !== '' &&
          mb_strlen($data['title']) <= 255)) &&
      (!array_key_exists('displayOrder', $data) ||
        (is_int($data['displayOrder']) && $data['displayOrder'] >= 0));
  }

  private function validItem(array $data): bool
  {
    $level = $data['level'] ?? null;
    return isset($data['name']) &&
      is_string($data['name']) &&
      trim($data['name']) !== '' &&
      mb_strlen(trim($data['name'])) <= 100 &&
      (!array_key_exists('level', $data) ||
        $level === null ||
        (is_string($level) && trim($level) !== '' && mb_strlen($level) <= 16)) &&
      (!array_key_exists('displayOrder', $data) ||
        (is_int($data['displayOrder']) && $data['displayOrder'] >= 0));
  }

  private function id(array $args): ?int
  {
    $value = $args['id'] ?? ($args['listId'] ?? null);
    return is_string($value) &&
      preg_match('/^[1-9][0-9]*$/D', $value) &&
      filter_var($value, FILTER_VALIDATE_INT) !== false
      ? (int) $value
      : null;
  }

  private function authenticated(
    Request $request,
    Response $response,
    callable $operation,
  ): Response {
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    try {
      return $operation($loginid);
    } catch (\OutOfBoundsException) {
      return $this->notFound($response);
    }
  }

  private function invalid(Response $response): Response
  {
    return $this->json(
      $response,
      ['success' => false, 'error' => 'backend.error.validation.invalidSkillList'],
      400,
    );
  }

  private function notFound(Response $response): Response
  {
    return $this->json($response, ['success' => false, 'error' => 'backend.error.notFound'], 404);
  }

  private function conflict(Response $response): Response
  {
    return $this->json(
      $response,
      ['success' => false, 'error' => 'backend.error.conflict.skillExists'],
      409,
    );
  }

  private function json(Response $response, array $data, int $status = 200): Response
  {
    $response->getBody()->write((string) json_encode($data));
    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }
}
