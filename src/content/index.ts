import type { PrivateContent } from './types'

type PrivateModule = { privateContent: PrivateContent }

const modules = import.meta.glob<PrivateModule>(
  ['./private.ts', './private.example.ts'],
  { eager: true },
)

export const content =
  modules['./private.ts']?.privateContent ??
  modules['./private.example.ts'].privateContent
