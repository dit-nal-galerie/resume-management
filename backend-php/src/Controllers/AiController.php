<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Services\AiClient;
use App\Services\AuthService;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class AiController
{
  public function __construct(private ?AiClient $client = null) {}

  public function complete(Request $request, Response $response): Response
  {
    if (AuthService::getUserIdFromToken($request) === null) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    $body = $request->getParsedBody();
    $prompt = is_array($body) ? $body['prompt'] ?? null : null;
    if (!is_string($prompt) || trim($prompt) === '' || mb_strlen($prompt) > 20000) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.validation.invalidPrompt'],
        400,
      );
    }

    try {
      $client = $this->client;
      if ($client === null) {
        $env = getenv('APP_ENV') ?: 'production';
        $client = new AiClient(\App\Config\ConfigLoader::load($env));
      }
      return $this->json($response, ['success' => true] + $client->complete($prompt));
    } catch (\InvalidArgumentException) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.ai.unavailable'],
        503,
      );
    } catch (\Throwable) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.ai.providerFailed'],
        502,
      );
    }
  }

  public function health(Request $request, Response $response): Response
  {
    try {
      $client = $this->client;
      if ($client === null) {
        $env = getenv('APP_ENV') ?: 'production';
        $client = new AiClient(\App\Config\ConfigLoader::load($env));
      }
      $available = $client->isConfigured();
      return $this->json(
        $response,
        ['success' => true, 'available' => $available],
        $available ? 200 : 503,
      );
    } catch (\Throwable) {
      return $this->json($response, ['success' => true, 'available' => false], 503);
    }
  }

  private function json(Response $response, array $data, int $status = 200): Response
  {
    $response->getBody()->write(json_encode($data, JSON_THROW_ON_ERROR));
    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }
}
