<?php

declare(strict_types=1);

use App\Services\AiClient;
use PHPUnit\Framework\TestCase;

final class AiClientTest extends TestCase
{
  private function config(): array
  {
    return [
      'AI_BASE_URL' => 'https://example.com/v1',
      'AI_ALLOWED_HOSTS' => 'example.com',
      'AI_API_KEY' => 'secret',
      'AI_MODEL' => 'test-model',
    ];
  }

  public function testSendsOpenAiCompatibleRequestAndReturnsContent(): void
  {
    $client = new AiClient($this->config(), function ($url, $headers, $body, $timeout): array {
      $this->assertSame('https://example.com/v1/chat/completions', $url);
      $this->assertSame('Bearer secret', $headers['Authorization']);
      $this->assertSame(30, $timeout);
      $this->assertSame('test-model', json_decode($body, true)['model']);
      return ['status' => 200, 'body' => '{"choices":[{"message":{"content":"answer"}}]}'];
    });

    $this->assertSame(['content' => 'answer'], $client->complete('question'));
  }

  public function testRejectsInvalidConfiguration(): void
  {
    $this->expectException(InvalidArgumentException::class);
    new AiClient(['AI_BASE_URL' => 'file:///secret', 'AI_API_KEY' => 'x', 'AI_MODEL' => 'm']);
  }

  public function testReportsValidConfigurationWithoutCallingProvider(): void
  {
    $transportCalled = false;
    $client = new AiClient($this->config(), function () use (&$transportCalled): array {
      $transportCalled = true;
      return ['status' => 200, 'body' => '{}'];
    });

    self::assertTrue($client->isConfigured());
    self::assertFalse($transportCalled);
  }

  public function testRejectsEmptyPrompt(): void
  {
    $client = new AiClient($this->config(), fn() => ['status' => 200, 'body' => '{}']);
    $this->expectException(InvalidArgumentException::class);
    $client->complete('  ');
  }

  public function testProviderErrorDoesNotExposeResponseDetails(): void
  {
    $client = new AiClient(
      $this->config(),
      fn() => ['status' => 401, 'body' => 'secret provider diagnostics'],
    );
    try {
      $client->complete('question');
      $this->fail('Expected provider failure.');
    } catch (RuntimeException $exception) {
      $this->assertSame('AI provider request failed.', $exception->getMessage());
      $this->assertStringNotContainsString('secret', $exception->getMessage());
    }
  }

  public function testRejectsHostOutsideAllowlistAndPrivateAddresses(): void
  {
    foreach (
      [
        ['https://other.example/v1', 'example.com'],
        ['http://127.0.0.1/v1', '127.0.0.1'],
        ['http://169.254.169.254/latest', '169.254.169.254'],
      ]
      as [$url, $allowlist]
    ) {
      $config = $this->config();
      $config['AI_BASE_URL'] = $url;
      $config['AI_ALLOWED_HOSTS'] = $allowlist;
      try {
        new AiClient($config);
        self::fail('Unsafe host should be rejected.');
      } catch (InvalidArgumentException $exception) {
        self::assertStringNotContainsString('secret', $exception->getMessage());
      }
    }
  }

  public function testPromptBoundaryAccepts20000AndRejects20001(): void
  {
    $client = new AiClient(
      $this->config(),
      fn() => ['status' => 200, 'body' => '{"choices":[{"message":{"content":"ok"}}]}'],
    );
    self::assertSame(['content' => 'ok'], $client->complete(str_repeat('x', 20000)));
    $this->expectException(InvalidArgumentException::class);
    $client->complete(str_repeat('x', 20001));
  }

  public function testTransportExceptionIsSanitized(): void
  {
    $client = new AiClient($this->config(), function (): array {
      throw new RuntimeException('secret key and timeout diagnostics');
    });
    $this->expectException(RuntimeException::class);
    $this->expectExceptionMessage('AI provider request failed.');
    $client->complete('question');
  }

  public function testMalformedAndIncompleteProviderResponsesAreRejected(): void
  {
    foreach (['not-json', '{"choices":[]}', '{"choices":[{"message":{}}]}'] as $body) {
      $client = new AiClient($this->config(), fn() => ['status' => 200, 'body' => $body]);
      try {
        $client->complete('question');
        self::fail('Invalid provider response should be rejected.');
      } catch (RuntimeException $exception) {
        self::assertSame('AI provider returned an invalid response.', $exception->getMessage());
      }
    }
  }
}
