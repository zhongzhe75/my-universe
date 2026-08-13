import { describe, expect, it } from 'vitest'
import { BleFrameCodec } from './BleFrameCodec'
import { decryptJson, deriveEncounterKey, encryptJson, generateEphemeralKeyPair, relationshipProof, secureRandomToken } from './encounterCrypto'
import type { SecureEncounterEnvelope } from './protocol'

describe('encounter cryptography and BLE framing', () => {
  it('derives the same ephemeral session key on both endpoints', async () => {
    const a = await generateEphemeralKeyPair(); const b = await generateEphemeralKeyPair()
    const keyA = await deriveEncounterKey(a.privateKey, b.publicKey, 'session', 'nonce-a', 'nonce-b', 1)
    const keyB = await deriveEncounterKey(b.privateKey, a.publicKey, 'session', 'nonce-a', 'nonce-b', 1)
    const encrypted = await encryptJson(keyA, { signal: 'hello' }, 'session|HELLO|1')
    await expect(decryptJson(keyB, encrypted.iv, encrypted.ciphertext, 'session|HELLO|1')).resolves.toEqual({ signal: 'hello' })
  })

  it('binds key derivation to both nonces and rejects a different context', async () => {
    const a = await generateEphemeralKeyPair(); const b = await generateEphemeralKeyPair()
    const correct = await deriveEncounterKey(a.privateKey, b.publicKey, 'session', 'nonce-a', 'nonce-b', 1)
    const wrong = await deriveEncounterKey(b.privateKey, a.publicKey, 'session', 'nonce-a', 'different', 1)
    const encrypted = await encryptJson(correct, { value: 1 }, 'session|HELLO|1')
    await expect(decryptJson(wrong, encrypted.iv, encrypted.ciphertext, 'session|HELLO|1')).rejects.toThrow()
  })

  it('rejects ciphertext or GCM tag tampering', async () => {
    const a = await generateEphemeralKeyPair(); const b = await generateEphemeralKeyPair()
    const key = await deriveEncounterKey(a.privateKey, b.publicKey, 'session', 'a', 'b', 1)
    const remote = await deriveEncounterKey(b.privateKey, a.publicKey, 'session', 'a', 'b', 1)
    const encrypted = await encryptJson(key, { private: 'payload' }, 'session|PUBLIC_PROFILE|2')
    const tampered = `${encrypted.ciphertext.slice(0, -2)}AA`
    await expect(decryptJson(remote, encrypted.iv, tampered, 'session|PUBLIC_PROFILE|2')).rejects.toThrow()
  })

  it('creates stable HMAC relationship proofs without exposing the secret', async () => {
    const secret = secureRandomToken(32)
    expect(await relationshipProof(secret, 'relationship', 'challenge')).toBe(await relationshipProof(secret, 'relationship', 'challenge'))
    expect(await relationshipProof(secret, 'relationship', 'challenge')).not.toBe(await relationshipProof(secret, 'relationship', 'other'))
  })

  it('chunks and reassembles a secure envelope with integrity metadata', async () => {
    const codec = new BleFrameCodec(48)
    const envelope: SecureEncounterEnvelope = { protocolVersion: 1, sessionId: 'session', messageId: 'message', messageType: 'PUBLIC_PROFILE', sequence: 4, iv: secureRandomToken(12), ciphertext: secureRandomToken(380) }
    const frames = await codec.encode(envelope)
    expect(frames.length).toBeGreaterThan(2)
    await expect(codec.decode([...frames].reverse())).resolves.toEqual(envelope)
  })

  it('rejects a missing or modified BLE frame', async () => {
    const codec = new BleFrameCodec(48)
    const envelope: SecureEncounterEnvelope = { protocolVersion: 1, sessionId: 's', messageId: 'm', messageType: 'HELLO', sequence: 1, iv: 'iv', ciphertext: secureRandomToken(180) }
    const frames = await codec.encode(envelope)
    await expect(codec.decode(frames.slice(1))).rejects.toThrow('invalid_frame_sequence')
    const changed = structuredClone(frames); changed[0].payload += 'x'
    await expect(codec.decode(changed)).rejects.toThrow('frame_integrity_failed')
  })
})
