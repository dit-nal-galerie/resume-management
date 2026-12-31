<?php

declare(strict_types=1);

namespace App\Services;

use RuntimeException;

final class AiClient
{
  private string $endpoint;
  private string $apiKey;
  private string $model;
  private int $timeout;

  /** @param null|callable(string, array<string, string>, string, int): array{status:int,body:string} $transport */
  public function __construct(array $config, private $transport = null)
  {
    $baseUrl = rtrim((string) ($config['AI_BASE_URL'] ?? ''), '/');
    $allowedHosts = $config['AI_ALLOWED_HOSTS'] ?? '';
    $this->apiKey = (string) ($config['AI_API_KEY'] ?? '');
    $this->model = (string) ($config['AI_MODEL'] ?? '');
    $timeout = filter_var($config['AI_TIMEOUT_SECONDS'] ?? 30, FILTER_VALIDATE_INT);
    $this->timeout = $timeout === false ? 0 : $timeout;

    if (
      !filter_var($baseUrl, FILTER_VALIDATE_URL) ||
      !in_array(parse_url($baseUrl, PHP_URL_SCHEME), ['http', 'https'], true)
    ) {
      throw new \InvalidArgumentException('AI_BASE_URL must be an HTTP(S) URL.');
    }
    $host = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));
    $allowedHosts = is_array($allowedHosts)
      ? $allowedHosts
      : preg_split('/\s*,\s*/', trim((string) $allowedHosts), -1, PREG_SPLIT_NO_EMPTY);
    $allowedHosts = array_map(
      static fn($item): string => strtolower(trim((string) $item)),
      $allowedHosts,
    );
    if (
      $host === '' ||
      parse_url($baseUrl, PHP_URL_USER) !== null ||
      parse_url($baseUrl, PHP_URL_PASS) !== null ||
      !in_array($host, $allowedHosts, true) ||
      filter_var($host, FILTER_VALIDATE_IP) !== false ||
      $this->isUnsafeResolvedHost($host)
    ) {
      throw new \InvalidArgumentException('AI_BASE_URL host is not allowed.');
    }
    if (trim($this->apiKey) === '' || trim($this->model) === '') {
      throw new \InvalidArgumentException('AI_API_KEY and AI_MODEL are required.');
    }
    if ($this->timeout < 1 || $this->timeout > 120) {
      throw new \InvalidArgumentException('AI_TIMEOUT_SECONDS must be between 1 and 120.');
    }

    $this->endpoint = str_ends_with($baseUrl, '/chat/completions')
      ? $baseUrl
      : $baseUrl . '/chat/completions';
  }

  /** @return array{content:string} */
  public function complete(string $prompt): array
  {
    if (trim($prompt) === '' || mb_strlen($prompt) > 20000) {
      throw new \InvalidArgumentException('Prompt must contain 1 to 20000 characters.');
    }

    $payload = json_encode(
      [
        'model' => $this->model,
        'messages' => [['role' => 'user', 'content' => $prompt]],
      ],
      JSON_THROW_ON_ERROR,
    );

    try {
      if ($this->transport !== null) {
        $result = ($this->transport)(
          $this->endpoint,
          ['Authorization' => 'Bearer ' . $this->apiKey, 'Content-Type' => 'application/json'],
          $payload,
          $this->timeout,
        );
      } else {
        $context = stream_context_create([
          'http' => [
            'method' => 'POST',
            'header' => "Authorization: Bearer {$this->apiKey}\r\nContent-Type: application/json\r\n",
            'content' => $payload,
            'timeout' => $this->timeout,
            'ignore_errors' => true,
            'follow_location' => 0,
            'max_redirects' => 0,
          ],
        ]);
        $body = @file_get_contents($this->endpoint, false, $context);
        $statusLine = $http_response_header[0] ?? '';
        preg_match('/\s(\d{3})\s/', $statusLine, $matches);
        $result = ['status' => (int) ($matches[1] ?? 0), 'body' => $body === false ? '' : $body];
      }
    } catch (\Throwable) {
      throw new RuntimeException('AI provider request failed.');
    }

    if (($result['status'] ?? 0) < 200 || ($result['status'] ?? 0) >= 300) {
      throw new RuntimeException('AI provider request failed.');
    }
    try {
      $response = json_decode($result['body'], true, 512, JSON_THROW_ON_ERROR);
    } catch (\Throwable) {
      throw new RuntimeException('AI provider returned an invalid response.');
    }
    $content = $response['choices'][0]['message']['content'] ?? null;
    if (!is_string($content) || trim($content) === '') {
      throw new RuntimeException('AI provider returned an invalid response.');
    }

    return ['content' => $content];
  }

  /**
   * Reports whether the client has a usable configuration without contacting the provider.
   */
  public function isConfigured(): bool
  {
    return $this->endpoint !== '' &&
      trim($this->apiKey) !== '' &&
      trim($this->model) !== '' &&
      $this->timeout >= 1 &&
      $this->timeout <= 120;
  }

  private function isUnsafeResolvedHost(string $host): bool
  {
    $addresses = gethostbynamel($host) ?: [];
    if (function_exists('dns_get_record')) {
      foreach (dns_get_record($host, DNS_AAAA) ?: [] as $record) {
        if (isset($record['ipv6'])) {
          $addresses[] = $record['ipv6'];
        }
      }
    }
    if ($addresses === []) {
      return true;
    }
    foreach (array_unique($addresses) as $address) {
      if (
        filter_var(
          $address,
          FILTER_VALIDATE_IP,
          FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE,
        ) === false
      ) {
        return true;
      }
    }
    return false;
  }
}
