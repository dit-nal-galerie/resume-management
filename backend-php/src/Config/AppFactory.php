<?php

declare(strict_types=1);

namespace App\Config;

use App\Middleware\CorsMiddleware;
use App\Middleware\JsonErrorHandler;
use Slim\App;
use Slim\Factory\AppFactory as SlimAppFactory;

/**
 * S-06: zentrale Slim-App-Factory – public/index.php liefert nur noch Bootstrap
 * (Env, display_errors) und ruft AppFactory::create($isProduction)->run() auf.
 *
 * Middleware-Kette, Ausführung von außen nach innen:
 *   Cors → Error (JsonErrorHandler) → Routing → BodyParsing → Routen
 *   (OPTIONS-Preflight beantwortet CorsMiddleware selbst)
 *
 * Warum so:
 * - Error AUSSERHALB von Routing/BodyParsing: fängt 404, 405 und alles, was in
 *   Routen wirft, und antwortet als JSON (JsonErrorHandler).
 * - Cors als äußerste Schicht: auch Fehlerantworten bekommen
 *   Access-Control-Allow-Origin, sonst kann das Frontend cross-origin die
 *   Fehler-Keys nicht lesen.
 * - Slim fügt Middleware LIFO hinzu (zuletzt hinzugefügt = äußerste Schicht),
 *   daher hier die Add-Reihenfolge BodyParsing → Routing → Error → Cors.
 */
final class AppFactory
{
  public static function create(bool $isProduction): App
  {
    $app = SlimAppFactory::create();

    // 1) Routen registrieren – innerste Ebene des Dispatch.
    $routes = require __DIR__ . '/../Routes/api.php';
    $routes($app);

    // Hinweis: bewusst KEINE OPTIONS-Catch-all-Route wie früher in
    // index.php – ein Muster wie /{routes:.+} macht jede unbekannte URL
    // "matchbar" und würde aus 404 fälschlich 405 machen. Den Preflight
    // beantwortet CorsMiddleware (outerste Schicht) selbst.

    // 2) Middleware in Add-Reihenfolge (Ausführung = umgekehrt):
    $app->addBodyParsingMiddleware();
    $app->addRoutingMiddleware();

    $errorMiddleware = $app->addErrorMiddleware(!$isProduction, true, true);
    $errorMiddleware->setDefaultErrorHandler(new JsonErrorHandler($app->getResponseFactory()));

    // 3) Äußerste Schicht: CORS-Header auf allen Antworten (auch Fehler).
    $app->add(new CorsMiddleware(self::allowedOrigins()));

    return $app;
  }

  /**
   * Erlaubte Origins über CORS_ORIGINS (komma-getrennt) konfigurierbar,
   * z. B. in render.yaml. Fallback = bisherige Werte.
   *
   * @return list<string>
   */
  private static function allowedOrigins(): array
  {
    $corsOrigins =
      getenv('CORS_ORIGINS') ?: 'https://bewerbungs.itprofi-4u.de,http://localhost:3000';

    return array_values(array_filter(array_map('trim', explode(',', $corsOrigins))));
  }
}
