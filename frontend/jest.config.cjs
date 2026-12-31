// jest.config.cjs (CommonJS, damit kein ts-node für die Konfiguration nötig ist)
/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'jsdom',
  // Schwere jsdom/i18n-Suites mit Coverage auf 2-Core-CI benötigen mehr Zeit.
  testTimeout: 15000,
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/src/setupTests.ts'],
  // queries.ts nutzt `import.meta.env` - Jest kann das nicht parsen.
  // ts-jest plus kleinen Aufräum-Transformer (siehe jest.transform.cjs),
  // ansonsten identisch zu `preset: 'ts-jest'`.
  transform: {
    '^.+\\.tsx?$': '<rootDir>/jest.transform.cjs',
  },
  moduleFileExtensions: ['ts', 'tsx', 'js'],
  testMatch: ['**/__tests__/**/*.+(ts|tsx|js)'],
  moduleNameMapper: {
    '^pdfjs-dist/build/pdf\\.worker\\.min\\.mjs\\?url$': '<rootDir>/jest.styleMock.cjs',
    '^pdfjs-dist$': '<rootDir>/jest.pdfMock.cjs',
    // tsconfig baseUrl "src" + paths "@/*" (Vite-Resolution für Jest nachbilden)
    '^@/(.*)$': '<rootDir>/src/$1',
    '^utils/(.*)$': '<rootDir>/src/utils/$1',
    // CSS-Import als leere Mock-Module (z. B. react-datepicker)
    '\\.css$': '<rootDir>/jest.styleMock.cjs',
  },
};
