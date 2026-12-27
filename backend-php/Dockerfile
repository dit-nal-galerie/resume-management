# Basis: PHP 8.2 + Apache
FROM php:8.2-apache

# Pakete & Extensions (S6500: --no-install-recommends + Apt-Listen in derselben
# Layer loeschen - kein nachtraeglicher Cache im Image, kleinere Zwischenbilder)
RUN apt-get update && apt-get install -y --no-install-recommends \
    git unzip libicu-dev libzip-dev libonig-dev \
  && docker-php-ext-install pdo_mysql intl mbstring zip \
  && php -r "exit(extension_loaded('intl') && extension_loaded('mbstring') ? 0 : 1);" \
 && a2enmod rewrite headers \
 && rm -rf /var/lib/apt/lists/*

# Render gibt automatisch $PORT vor -> NICHT fix auf 10000 setzen!
# Passe Apache an, damit er auf $PORT hört
RUN sed -ri -e 's/Listen 80/Listen ${PORT}/' /etc/apache2/ports.conf \
 && sed -ri -e 's!<VirtualHost \*:80>!<VirtualHost \*:${PORT}>!' /etc/apache2/sites-available/000-default.conf

# DocumentRoot auf /var/www/html/public
ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
RUN sed -ri -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/000-default.conf \
 && sed -ri -e 's!/var/www/!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/apache2.conf \
 && printf "\n<Directory /var/www/html/public>\n\tAllowOverride All\n</Directory>\n" >> /etc/apache2/apache2.conf

# Composer
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Oeffentliche CA (ISRG Root X1) fuer die Demo-DB TiDB Cloud - deren Public
# Endpoint erzwingt TLS; Pfad wird ueber Env DB_SSL_CA aktiviert (siehe render.yaml).
COPY certs/isrgrootx1.pem /etc/ssl/certs/isrgrootx1.pem

WORKDIR /var/www/html

# Nur zur Laufzeit noetige Dateien (S6470): explizite COPY-Liste statt "COPY .".
# Ausserhalb des Images bleiben damit automatisch:
#   tests/, docker/, db/, schema-resumes.sql (Dev-DB-Skript), *.md, IDE-Dateien,
#   phpunit.xml.dist, vendor/ (frisch per composer install), .env* (Git-ignored
#   UND in .dockerignore) - .dockerignore laeuft als zweite Schicht fuer alle
#   COPY-Statements. Es kopiert werden: Composer-Manifeste, Slim-Frontcontroller,
#   public/ (DocumentRoot inkl. .htaccess), src/ und die Public-CA.
COPY composer.json composer.lock ./
COPY index.php ./
COPY public/ ./public/
COPY src/ ./src/
COPY certs/ ./certs/

# Production-Install (ohne dev)
RUN composer install --no-interaction --prefer-dist --no-dev --optimize-autoloader

# Nicht als root laufen (S6471):
# - Die App schreibt nirgends ins Image/Dateisystem: Dokumente & Fotos sind
#   MySQL-BLOBs (ADR-1), Sessions gibt es nicht (JWT im HttpOnly-Cookie),
#   error_log() laeuft in Apache's ErrorLog.
# - Apache braucht zum Start nur Schreibrechte fuer PID-, Lock- und Log-Verzeichnis
#   (apache2-foreground loescht die PID-Datei) - die gehoeren hier dem App-User.
# - Kein Bind auf Port < 1024: Render setzt PORT=10000, Apache hoert dank sed auf
#   ${PORT}. Ein Root-Start waere fuer diesen Port nicht noetig.
RUN useradd --system --gid www-data --home-dir /var/www --no-create-home \
      --shell /usr/sbin/nologin app \
 && mkdir -p /var/run/apache2 /var/lock/apache2 /var/log/apache2 \
 && chown -R app:www-data /var/www/html /var/run/apache2 /var/lock/apache2 \
      /var/log/apache2
USER app

# Hinweise zum Deploy auf Render:
# - KEIN "EXPOSE ${PORT}": PORT ist zur Build-Zeit nicht definiert, und Render
#   leitet Traffic selbst auf die zur Laufzeit gesetzte PORT-Variable um.
#   (Apache hoert dank sed-Logschrift auf ${PORT} - siehe oben - das reicht.)
# - KEIN Docker HEALTHCHECK: Render ignoriert ihn und nutzt eigene HTTP-Proben
#   (render.yaml: healthCheckPath: /health). curl waere zudem nicht installiert.
