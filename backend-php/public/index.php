<?php

declare(strict_types=1);

require __DIR__ . '/../vendor/autoload.php';

use App\Config\AppFactory;

// Optionale Env-Datei laden: lokal backend-php/.env, auf dem Shared-Hosting
// /config/.env (ausserhalb des Web-Roots). Bereits gesetzte Variablen
// (z. B. .htaccess SetEnv oder Render-Dashboard) bleiben unveraendert,
// weil Dotenv immutable geladen wird. Ohne Datei passiert nichts.
foreach ([__DIR__ . '/../.env', __DIR__ . '/../../config/.env'] as $envFile) {
  if (is_file($envFile)) {
    \Dotenv\Dotenv::createImmutable(dirname($envFile), basename($envFile))->safeLoad();
  }
}

// Produktion: keine Fehlerausgabe im Response (nur Logging).
$isProduction = (getenv('APP_ENV') ?: 'production') === 'production';

ini_set('display_errors', $isProduction ? '0' : '1');
ini_set('display_startup_errors', $isProduction ? '0' : '1');
error_reporting(E_ALL);

// Middleware (JSON-ErrorHandler, CORS, Routing, BodyParsing) und Routen
// stecken in der zentralen Factory (S-06) – hier bleibt nur das Bootstrap.
AppFactory::create($isProduction)->run();
