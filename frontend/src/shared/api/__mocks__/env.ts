// Jest-Variante von src/shared/api/env.ts.
// In ts-jest (CommonJS) existiert import.meta nicht – jest.config.cjs mappt
// den Import './env' auf diese Datei, Vite nutzt im Build die echte env.ts.
export const API_URL = 'http://localhost:8888';
