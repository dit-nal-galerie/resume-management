<?php

declare(strict_types=1);

use App\Controllers\AiController;
use PHPUnit\Framework\TestCase;

final class AiControllerTest extends TestCase
{
  use TestHelpers;

  private array $originalEnv = [];

  protected function setUp(): void
  {
    foreach (
      ['APP_ENV', 'AI_BASE_URL', 'AI_ALLOWED_HOSTS', 'AI_API_KEY', 'AI_MODEL', 'AI_TIMEOUT_SECONDS']
      as $name
    ) {
      $this->originalEnv[$name] = getenv($name);
    }
    putenv('APP_ENV=ai-controller-test-missing-config');
    foreach (
      ['AI_BASE_URL', 'AI_ALLOWED_HOSTS', 'AI_API_KEY', 'AI_MODEL', 'AI_TIMEOUT_SECONDS']
      as $name
    ) {
      putenv($name);
    }
  }

  protected function tearDown(): void
  {
    foreach ($this->originalEnv as $name => $value) {
      $value === false ? putenv($name) : putenv("{$name}={$value}");
    }
  }

  public function testCompleteRequiresAuthentication(): void
  {
    $response = (new AiController())->complete(
      $this->makeRequest('POST', '/ai/complete', ['prompt' => 'hello']),
      $this->makeResponse(),
    );

    self::assertSame(401, $response->getStatusCode());
    self::assertSame(
      ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
      $this->jsonBody($response),
    );
  }

  public function testCompleteRejectsInvalidPromptWithoutProvider(): void
  {
    $response = (new AiController())->complete(
      $this->makeAuthRequest('POST', '/ai/complete', ['prompt' => '  ']),
      $this->makeResponse(),
    );

    self::assertSame(400, $response->getStatusCode());
    self::assertSame(
      ['success' => false, 'error' => 'backend.error.validation.invalidPrompt'],
      $this->jsonBody($response),
    );
  }

  public function testCompleteReturnsUniformJsonForUnavailableConfiguration(): void
  {
    $response = (new AiController())->complete(
      $this->makeAuthRequest('POST', '/ai/complete', ['prompt' => 'hello']),
      $this->makeResponse(),
    );

    self::assertSame(503, $response->getStatusCode());
    self::assertSame('application/json', $response->getHeaderLine('Content-Type'));
    self::assertSame(
      ['success' => false, 'error' => 'backend.error.ai.unavailable'],
      $this->jsonBody($response),
    );
  }

  public function testHealthReportsUnavailableConfiguration(): void
  {
    $response = (new AiController())->health(
      $this->makeRequest('GET', '/ai/health'),
      $this->makeResponse(),
    );

    self::assertSame(503, $response->getStatusCode());
    self::assertSame(['success' => true, 'available' => false], $this->jsonBody($response));
  }

  public function testHealthReportsAvailableWhenConfigurationIsValid(): void
  {
    putenv('AI_BASE_URL=https://example.com/v1');
    putenv('AI_ALLOWED_HOSTS=example.com');
    putenv('AI_API_KEY=test-key');
    putenv('AI_MODEL=test-model');
    putenv('AI_TIMEOUT_SECONDS=5');

    $response = (new AiController())->health(
      $this->makeRequest('GET', '/ai/health'),
      $this->makeResponse(),
    );

    self::assertSame(200, $response->getStatusCode());
    self::assertSame(['success' => true, 'available' => true], $this->jsonBody($response));
  }

  public function testCompleteReturnsSuccessfulMockedCompletion(): void
  {
    $client = new \App\Services\AiClient(
      [
        'AI_BASE_URL' => 'https://example.com/v1',
        'AI_ALLOWED_HOSTS' => 'example.com',
        'AI_API_KEY' => 'test-key',
        'AI_MODEL' => 'test-model',
      ],
      fn() => ['status' => 200, 'body' => '{"choices":[{"message":{"content":"finished"}}]}'],
    );
    $response = (new AiController($client))->complete(
      $this->makeAuthRequest('POST', '/ai/complete', ['prompt' => 'hello']),
      $this->makeResponse(),
    );
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(['success' => true, 'content' => 'finished'], $this->jsonBody($response));
  }
}
