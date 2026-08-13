/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MOTION_SCALE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
