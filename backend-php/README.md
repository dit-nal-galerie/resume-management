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
