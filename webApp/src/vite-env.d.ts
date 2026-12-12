/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_STUVVION_ENVIRONMENT: string;
  /** Management: identidad (login de clientes). */
  readonly VITE_STUVVION_API_BASE_URL: string;
  /** stuvgraph-api: contenido, medios, IA. */
  readonly VITE_STUVGRAPH_API_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
