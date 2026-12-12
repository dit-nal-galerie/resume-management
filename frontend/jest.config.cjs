// jest.config.cjs (CommonJS, damit kein ts-node für die Konfiguration nötig ist)
/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'jsdom',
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
    // tsconfig baseUrl "src" + paths "@/*" (Vite-Resolution für Jest nachbilden)
    '^@/(.*)$': '<rootDir>/src/$1',
    '^utils/(.*)$': '<rootDir>/src/utils/$1',
    // Styles als leere Mock-Module (z. B. react-datepicker und SCSS-Layout)
    '\\.(css|scss)$': '<rootDir>/jest.styleMock.cjs',
  },
};
