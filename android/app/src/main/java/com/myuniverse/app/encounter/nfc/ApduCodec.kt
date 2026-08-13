package com.myuniverse.app.encounter.nfc

import java.nio.ByteBuffer

data class ApduChunk(val index: Int, val total: Int, val payload: ByteArray)

object ApduCodec {
    const val AID = "F04D59554E4956"
    val STATUS_OK = byteArrayOf(0x90.toByte(), 0x00)
    val STATUS_INACTIVE = byteArrayOf(0x69.toByte(), 0x85.toByte())
    val STATUS_INVALID = byteArrayOf(0x6A.toByte(), 0x80.toByte())
    private const val CHUNK_SIZE = 180

    fun selectCommand(): ByteArray {
        val aid = hex(AID)
        return byteArrayOf(0x00, 0xA4.toByte(), 0x04, 0x00, aid.size.toByte()) + aid + byteArrayOf(0x00)
    }

    fun readCommand(index: Int): ByteArray = byteArrayOf(0x80.toByte(), 0xCA.toByte(), (index shr 8).toByte(), index.toByte(), 0x00)
    fun isSelect(command: ByteArray): Boolean = command.size >= 5 && command[0] == 0x00.toByte() && command[1] == 0xA4.toByte()
    fun readIndex(command: ByteArray): Int? = if (command.size >= 5 && command[0] == 0x80.toByte() && command[1] == 0xCA.toByte()) ((command[2].toInt() and 0xff) shl 8) or (command[3].toInt() and 0xff) else null

    fun encodeChunk(payload: ByteArray, index: Int): ByteArray {
        val total = maxOf(1, (payload.size + CHUNK_SIZE - 1) / CHUNK_SIZE)
        require(index in 0 until total)
        val start = index * CHUNK_SIZE
        val chunk = payload.copyOfRange(start, minOf(payload.size, start + CHUNK_SIZE))
        return ByteBuffer.allocate(7 + chunk.size + STATUS_OK.size).apply {
            put('M'.code.toByte()); put('U'.code.toByte()); put(1)
            putShort(index.toShort()); putShort(total.toShort()); put(chunk); put(STATUS_OK)
        }.array()
    }

    fun decodeChunk(response: ByteArray): ApduChunk {
        require(response.size >= 9 && response.takeLast(2).toByteArray().contentEquals(STATUS_OK)) { "APDU status failed" }
        val buffer = ByteBuffer.wrap(response, 0, response.size - 2)
        require(buffer.get() == 'M'.code.toByte() && buffer.get() == 'U'.code.toByte() && buffer.get() == 1.toByte()) { "APDU response invalid" }
        val index = buffer.short.toInt() and 0xffff
        val total = buffer.short.toInt() and 0xffff
        return ApduChunk(index, total, ByteArray(buffer.remaining()).also(buffer::get))
    }

    fun reassemble(chunks: List<ApduChunk>): ByteArray {
        val ordered = chunks.sortedBy { it.index }
        require(ordered.isNotEmpty() && ordered.size == ordered.first().total && ordered.indices.all { ordered[it].index == it }) { "APDU bootstrap incomplete" }
        return ordered.flatMap { it.payload.asIterable() }.toByteArray()
    }

    private fun hex(value: String): ByteArray = ByteArray(value.length / 2) { index -> value.substring(index * 2, index * 2 + 2).toInt(16).toByte() }
}
