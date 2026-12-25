<?php

namespace App\Config;

use PDO;
use PDOException;

class DB
{
  public static function connect(): PDO
  {
    // getenv() gibt false zurueck, wenn die Variable fehlt -> '?'-Operator
    // greift hier nicht, deshalb ':' (falsy-Check).
    $env = getenv('APP_ENV') ?: 'production';
    $config = ConfigLoader::load($env);

    try {
      return new PDO(
        self::dsn($config),
        $config['DB_USER'],
        $config['DB_PASSWORD'],
        self::sslOptions(),
      );
    } catch (PDOException $e) {
      die('DB connection failed: ' . $e->getMessage());
    }
  }

  public static function dsn(array $config): string
  {
    return "mysql:host={$config['DB_HOST']};port={$config['DB_PORT']};dbname={$config['DB_NAME']};charset=utf8mb4";
  }

  /**
   * Optionale PDO-SSL-Optionen: nur wenn DB_SSL_CA gesetzt ist (z. B. TiDB
   * Cloud, dessen Public Endpoint TLS erzwingt). Ohne die Env-Var bleibt das
   * Verhalten unveraendert (lokal, CI, Prod-Plesk ohne SSL-Zwang).
   */
  public static function sslOptions(): array
  {
    $ca = getenv('DB_SSL_CA');
    if ($ca === false || $ca === '') {
      return [];
    }

    return [PDO::MYSQL_ATTR_SSL_CA => $ca];
  }
}
