// frontend/jest.transform.cjs
//
// Jest (CommonJS) kann `import.meta` nicht parsen - queries.ts nutzt aber
// `import.meta.env` fuer die API-Basis-URL. Dieser Transformer kompiliert
// unveraendert mit ts-jest und ersetzt ausschliesslich den Ausdruck
// `import.meta.env` durch ein leeres Objekt: alle Zugriffe fallen damit auf
// ihre `??`-Defaults zurueck (VITE_API_TYPE -> 'php', Base-URL
// 'http://localhost:8888'), das ist in Tests genau das erwartete Verhalten.
// Sonst identisch zu `preset: 'ts-jest'` (transform-Optionen {}).
// CJS-Datei: require() ist hier der einzige moegliche Import-Weg.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tsJest = require('ts-jest').default.createTransformer({});

module.exports = {
  process(src, filename, config, options) {
    return tsJest.process(src.replace(/import\.meta\.env/g, '({})'), filename, config, options);
  },
};
