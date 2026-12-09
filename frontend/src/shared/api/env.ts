// src/shared/api/env.ts
// Vite-Env-Zugriff (import.meta) – bewusst isoliert: Jest kann import.meta
// nicht ausführen (ts-jest transpiliert auf CommonJS), apiRequest und die
// Unit-Tests greifen deshalb nur auf diese kleine Konfiguration zu.
// S-09: PHP (backend-php) ist das einzige Backend – es gibt nur noch die
// PHP-Basis-URL, kein API_TYPE- und kein Node-URL-Switch mehr.
export const API_URL = import.meta.env.VITE_API_URL_PHP ?? 'http://localhost:8888';
