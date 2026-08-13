import { canonicalSerialize } from './canonicalSerialize'

export async function sha256(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalSerialize(value))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function verifyPayloadChecksum(payload: unknown, expected: string): Promise<boolean> {
  return (await sha256(payload)) === expected.toLowerCase()
}
