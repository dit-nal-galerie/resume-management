<?php

declare(strict_types=1);

namespace App\Middleware;

use Psr\Http\Message\ResponseFactoryInterface;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Slim\Exception\HttpException;
use Slim\Exception\HttpMethodNotAllowedException;
use Slim\Exception\HttpNotFoundException;
use Slim\Interfaces\ErrorHandlerInterface;
use Throwable;

/**
 * S-06: einheitliche JSON-Fehlerantworten für alle nicht abgefangenen Ausnahmen.
 *
 * Antwortform immer: {"success":false,"error":"<i18n-Key>"} mit passendem Status
 * und Content-Type application/json. Der Body enthält bewusst weder Stacktrace
 * noch Personendaten (PSI) – Details gehen ausschließlich via error_log ins Log.
 * Die Keys übersetzt das Frontend (de/en, siehe translation.json).
 */
final class JsonErrorHandler implements ErrorHandlerInterface
{
  public function __construct(private ResponseFactoryInterface $responseFactory) {}

  /**
   * Signatur vorgegeben von Slim\Interfaces\ErrorHandlerInterface.
   * $displayErrorDetails/$logErrorDetails steuern nur die Logtiefe, nie den Body.
   */
  public function __invoke(
    ServerRequestInterface $request,
    Throwable $exception,
    bool $displayErrorDetails,
    bool $logErrors,
    bool $logErrorDetails,
  ): ResponseInterface {
    [$status, $key] = $this->classify($exception);

    if ($logErrors) {
      $log = sprintf(
        '[error-handler] %d %s: %s (%s:%d)',
        $status,
        $exception::class,
        $exception->getMessage(),
        $exception->getFile(),
        $exception->getLine(),
      );
      // Vollständiger Trace nur bei Serverfehlern – 404/405 sind Routine.
      if ($logErrorDetails && $status >= 500) {
        $log .= "\n" . $exception->getTraceAsString();
      }
      error_log($log);
    }

    $response = $this->responseFactory->createResponse($status);
    $response->getBody()->write(json_encode(['success' => false, 'error' => $key]));

    return $response->withHeader('Content-Type', 'application/json');
  }

  /** @return array{0:int,1:string} [HTTP-Status, i18n-Key] */
  private function classify(Throwable $exception): array
  {
    if ($exception instanceof HttpNotFoundException) {
      return [404, 'backend.error.notFound.route'];
    }

    if ($exception instanceof HttpMethodNotAllowedException) {
      return [405, 'backend.error.methodNotAllowed'];
    }

    // Slim-HttpExceptions tragen den Status im Code (z. B. 400/401/403/429).
    if ($exception instanceof HttpException) {
      $status = $exception->getCode() > 0 ? (int) $exception->getCode() : 400;

      return [$status, $this->keyForStatus($status)];
    }

    return [500, 'backend.error.internal'];
  }

  private function keyForStatus(int $status): string
  {
    if ($status === 401) {
      return 'backend.error.auth.unauthorized';
    }
    if ($status === 403) {
      return 'backend.error.auth.noPermission';
    }
    if ($status >= 500) {
      return 'backend.error.internal';
    }

    return 'backend.error.validation.badRequest';
  }
}
