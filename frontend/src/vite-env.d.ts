/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_URL_PHP: string;
  // Weitere Variablen hier
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
