package com.myuniverse.app.encounter.ble

import com.myuniverse.app.encounter.crypto.EncounterCrypto
import java.nio.ByteBuffer
import java.util.UUID

data class DecodedFrame(
    val messageKey: Long,
    val chunkIndex: Int,
    val totalChunks: Int,
    val payload: ByteArray,
)

object BleFrameCodec {
    // Fits the minimum ATT payload (MTU 23 -> 20 bytes). Full UUID, length and
    // SHA-256 live in the reassembled logical body rather than every frame.
    private const val HEADER_SIZE = 15
    private const val BODY_METADATA_SIZE = 52
    private const val VERSION: Byte = 1

    fun encode(messageId: UUID, payload: ByteArray, maxFrameSize: Int = 180): List<ByteArray> {
        require(maxFrameSize > HEADER_SIZE) { "Frame size too small" }
        val hash = EncounterCrypto.sha256(payload)
        val body = ByteBuffer.allocate(BODY_METADATA_SIZE + payload.size).apply {
            putLong(messageId.mostSignificantBits)
            putLong(messageId.leastSignificantBits)
            putInt(payload.size)
            put(hash)
            put(payload)
        }.array()
        val chunkSize = maxFrameSize - HEADER_SIZE
        val count = maxOf(1, (body.size + chunkSize - 1) / chunkSize)
        require(count <= 0xffff) { "BLE message too large" }
        val messageKey = messageId.mostSignificantBits xor messageId.leastSignificantBits
        return (0 until count).map { index ->
            val start = index * chunkSize
            val end = minOf(body.size, start + chunkSize)
            val chunk = body.copyOfRange(start, end)
            ByteBuffer.allocate(HEADER_SIZE + chunk.size).apply {
                put('M'.code.toByte()); put('U'.code.toByte()); put(VERSION)
                putLong(messageKey); putShort(index.toShort()); putShort(count.toShort()); put(chunk)
            }.array()
        }
    }

    fun decodeFrame(value: ByteArray): DecodedFrame {
        require(value.size >= HEADER_SIZE) { "Frame truncated" }
        val buffer = ByteBuffer.wrap(value)
        require(buffer.get() == 'M'.code.toByte() && buffer.get() == 'U'.code.toByte()) { "Frame magic mismatch" }
        require(buffer.get() == VERSION) { "Frame version mismatch" }
        val messageKey = buffer.long
        val index = buffer.short.toInt() and 0xffff
        val count = buffer.short.toInt() and 0xffff
        val payload = ByteArray(buffer.remaining()).also(buffer::get)
        require(count > 0 && index < count) { "Frame metadata invalid" }
        return DecodedFrame(messageKey, index, count, payload)
    }

    fun reassemble(values: List<ByteArray>): ByteArray {
        require(values.isNotEmpty()) { "No BLE frames" }
        val frames = values.map(::decodeFrame).sortedBy { it.chunkIndex }
        val first = frames.first()
        require(frames.size == first.totalChunks) { "BLE frame set incomplete" }
        require(frames.indices.all { index -> frames[index].chunkIndex == index }) { "BLE frame order invalid" }
        require(frames.all { it.messageKey == first.messageKey && it.totalChunks == first.totalChunks }) { "BLE frame metadata mismatch" }
        val body = frames.flatMap { it.payload.asIterable() }.toByteArray()
        require(body.size >= BODY_METADATA_SIZE) { "BLE message metadata truncated" }
        val buffer = ByteBuffer.wrap(body)
        val messageId = UUID(buffer.long, buffer.long)
        require(messageId.mostSignificantBits xor messageId.leastSignificantBits == first.messageKey) { "BLE message ID mismatch" }
        val totalLength = buffer.int
        val hash = ByteArray(32).also(buffer::get)
        require(totalLength >= 0 && buffer.remaining() == totalLength) { "BLE message length mismatch" }
        val payload = ByteArray(totalLength).also(buffer::get)
        require(EncounterCrypto.sha256(payload).contentEquals(hash)) { "BLE frame integrity failed" }
        return payload
    }
}

class BleFrameAccumulator(private val timeoutMs: Long = 15_000) {
    private data class Pending(val startedAt: Long, val frames: MutableMap<Int, ByteArray>, val expected: Int)
    private val pending = mutableMapOf<Long, Pending>()

    @Synchronized fun accept(value: ByteArray, now: Long = System.currentTimeMillis()): ByteArray? {
        pending.entries.removeAll { now - it.value.startedAt > timeoutMs }
        val frame = BleFrameCodec.decodeFrame(value)
        val item = pending.getOrPut(frame.messageKey) { Pending(now, mutableMapOf(), frame.totalChunks) }
        require(item.expected == frame.totalChunks) { "BLE message frame count changed" }
        item.frames[frame.chunkIndex] = value
        if (item.frames.size != item.expected) return null
        pending.remove(frame.messageKey)
        return BleFrameCodec.reassemble(item.frames.toSortedMap().values.toList())
    }
}
