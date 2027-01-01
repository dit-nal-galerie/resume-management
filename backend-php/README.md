# PHP Slim Backend

## 🔧 Установка

```bash
composer install
cp .env.example .env
```
# Career API identity contract

All `/me/{education|experience}` collection and item requests (GET, POST, PUT,
DELETE) must send `X-Expected-Login-Id` with the positive decimal `loginid`
obtained from the current authenticated `/me` response. The backend verifies
that this value exactly matches the strictly validated loginid in the request's
JWT before dispatching to the controller or touching storage. It is a stale-tab
guard only and is never an authorization credential; ownership remains derived
solely from JWT identity.

Missing/malformed header returns HTTP 400 with
`{"success":false,"error":"backend.error.auth.expectedLoginIdRequired"}`.
Mismatch returns HTTP 409 with
`{"success":false,"error":"backend.error.auth.identityChanged"}`. Missing or
invalid JWT remains HTTP 401. Frontends should stop the operation and refresh
authentication/profile state on 409. CORS preflight allows this header.

## Real-stack MySQL preflight

Before a real-stack run, verify the isolated test target with
`php tests/real-stack/preflight.php`. The script is read-only and fails closed.
It uses `REAL_STACK_MYSQL=1`, `REAL_STACK_DB_USER`,
`REAL_STACK_DB_PASSWORD`, and an independently obtained
`REAL_STACK_EXPECTED_SERVER_UUID`. Host and database are fixed to
`127.0.0.1` and `bewerbungs_test`; `REAL_STACK_DB_PORT` defaults to `8889`
and, if overridden, must be a decimal TCP port. It never prints credentials,
UUIDs, SQL, or exception messages. Offline coverage is provided by
`vendor/bin/phpunit tests/Unit/RealStackPreflightTest.php`.
