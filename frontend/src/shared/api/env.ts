// src/shared/api/env.ts
// Vite-Env-Zugriff (import.meta) – bewusst isoliert: Jest kann import.meta
// nicht ausführen (ts-jest transpiliert auf CommonJS), apiRequest und die
// Unit-Tests greifen deshalb nur auf diese kleine Konfiguration zu.
const API_TYPE = import.meta.env.VITE_API_TYPE ?? 'php';

export const API_URL =
  API_TYPE === 'php'
    ? (import.meta.env.VITE_API_URL_PHP ?? 'http://localhost:8888')
    : (import.meta.env.VITE_API_URL_NODE ?? 'http://localhost:3001');
