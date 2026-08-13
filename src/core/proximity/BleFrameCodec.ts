import { sha256 } from '../backup/checksum'
import type { BleFrame, SecureEncounterEnvelope } from './protocol'
import { proximityProtocolVersion } from './protocol'

export class BleFrameCodec {
  constructor(private readonly chunkSize = 160) {
    if (chunkSize < 32) throw new Error('BLE chunk size is too small')
  }

  async encode(envelope: SecureEncounterEnvelope): Promise<BleFrame[]> {
    const payload = JSON.stringify(envelope)
    const payloadHash = await sha256(payload)
    const chunks: string[] = []
    for (let offset = 0; offset < payload.length; offset += this.chunkSize) chunks.push(payload.slice(offset, offset + this.chunkSize))
    return chunks.map((chunk, chunkIndex) => ({
      protocolVersion: proximityProtocolVersion,
      sessionId: envelope.sessionId,
      messageId: envelope.messageId,
      chunkIndex,
      totalChunks: chunks.length,
      totalLength: payload.length,
      payloadHash,
      payload: chunk,
    }))
  }

  async decode(frames: BleFrame[]): Promise<SecureEncounterEnvelope> {
    if (!frames.length) throw new Error('missing_frames')
    const ordered = [...frames].sort((a, b) => a.chunkIndex - b.chunkIndex)
    const head = ordered[0]
    if (head.totalChunks !== ordered.length || ordered.some((frame, index) => frame.chunkIndex !== index || frame.messageId !== head.messageId || frame.sessionId !== head.sessionId || frame.totalChunks !== head.totalChunks || frame.payloadHash !== head.payloadHash)) throw new Error('invalid_frame_sequence')
    const payload = ordered.map((frame) => frame.payload).join('')
    if (payload.length !== head.totalLength || await sha256(payload) !== head.payloadHash) throw new Error('frame_integrity_failed')
    return JSON.parse(payload) as SecureEncounterEnvelope
  }
}
