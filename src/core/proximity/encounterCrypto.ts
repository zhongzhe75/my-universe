const encoder = new TextEncoder()
const decoder = new TextDecoder()

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}
function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

export interface EphemeralKeyPair { privateKey: CryptoKey; publicKey: string }

export function secureRandomToken(bytes = 32): string {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function generateEphemeralKeyPair(): Promise<EphemeralKeyPair> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  return { privateKey: pair.privateKey, publicKey: bytesToBase64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))) }
}

export async function deriveEncounterKey(
  privateKey: CryptoKey,
  remotePublicKey: string,
  sessionId: string,
  initiatorNonce: string,
  receiverNonce: string,
  protocolVersion: number,
): Promise<CryptoKey> {
  const remote = await crypto.subtle.importKey('raw', base64ToBytes(remotePublicKey), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: remote }, privateKey, 256)
  const material = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey({
    name: 'HKDF', hash: 'SHA-256',
    salt: encoder.encode(`${sessionId}|${initiatorNonce}|${receiverNonce}|${protocolVersion}`),
    info: encoder.encode('my-universe/encounter/session-key'),
  }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function encryptJson(key: CryptoKey, value: unknown, additionalData: string): Promise<{ iv: string; ciphertext: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(additionalData), tagLength: 128 }, key, encoder.encode(JSON.stringify(value)))
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) }
}

export async function decryptJson<T>(key: CryptoKey, iv: string, ciphertext: string, additionalData: string): Promise<T> {
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64ToBytes(iv), additionalData: encoder.encode(additionalData), tagLength: 128 }, key, base64ToBytes(ciphertext))
  return JSON.parse(decoder.decode(plaintext)) as T
}

export async function relationshipProof(secret: string, relationshipId: string, challenge: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', base64ToBytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return bytesToBase64(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${relationshipId}|${challenge}`))))
}

export function cryptoBytesToBase64(bytes: Uint8Array): string { return bytesToBase64(bytes) }
export function cryptoBase64ToBytes(value: string): Uint8Array { return base64ToBytes(value) }
