package com.myuniverse.app.encounter.nfc

import java.nio.ByteBuffer

data class ApduChunk(val index: Int, val total: Int, val payload: ByteArray)
class ApduProtocolException(val code: String, message: String) : IllegalArgumentException(message)

object ApduCodec {
    const val AID = "F04D59554E4956"
    val STATUS_OK = byteArrayOf(0x90.toByte(), 0x00)
    val STATUS_INACTIVE = byteArrayOf(0x69.toByte(), 0x85.toByte())
    val STATUS_INVALID = byteArrayOf(0x6A.toByte(), 0x80.toByte())
    val STATUS_AID_NOT_FOUND = byteArrayOf(0x6A.toByte(), 0x82.toByte())
    private const val CHUNK_SIZE = 180

    fun selectCommand(): ByteArray {
        val aid = hex(AID)
        return byteArrayOf(0x00, 0xA4.toByte(), 0x04, 0x00, aid.size.toByte()) + aid + byteArrayOf(0x00)
    }

    fun readCommand(index: Int): ByteArray = byteArrayOf(0x80.toByte(), 0xCA.toByte(), (index shr 8).toByte(), index.toByte(), 0x00)
    fun isSelect(command: ByteArray): Boolean = command.contentEquals(selectCommand())
    fun isSelectInstruction(command: ByteArray): Boolean = command.size >= 2 && command[0] == 0x00.toByte() && command[1] == 0xA4.toByte()
    fun readerAid(): String {
        val command = selectCommand(); val length = command[4].toInt() and 0xff
        return command.copyOfRange(5, 5 + length).joinToString("") { "%02X".format(it) }
    }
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
        if (response.size < 2) throw ApduProtocolException("SELECT_AID_FAILED", "APDU response has no status word")
        val status = response.takeLast(2).toByteArray()
        if (!status.contentEquals(STATUS_OK)) {
            val code = if (status.contentEquals(STATUS_AID_NOT_FOUND) || status.contentEquals(STATUS_INACTIVE)) "SELECT_AID_REJECTED" else "SELECT_AID_FAILED"
            throw ApduProtocolException(code, "APDU status ${status.joinToString("") { "%02X".format(it) }}")
        }
        if (response.size < 9) throw ApduProtocolException("SELECT_AID_FAILED", "APDU response payload is too short")
        val buffer = ByteBuffer.wrap(response, 0, response.size - 2)
        if (buffer.get() != 'M'.code.toByte() || buffer.get() != 'U'.code.toByte() || buffer.get() != 1.toByte()) throw ApduProtocolException("SELECT_AID_FAILED", "APDU response header or protocol version is invalid")
        val index = buffer.short.toInt() and 0xffff
        val total = buffer.short.toInt() and 0xffff
        if (total < 1 || index >= total) throw ApduProtocolException("SELECT_AID_FAILED", "APDU chunk bounds are invalid")
        return ApduChunk(index, total, ByteArray(buffer.remaining()).also(buffer::get))
    }

    fun reassemble(chunks: List<ApduChunk>): ByteArray {
        val ordered = chunks.sortedBy { it.index }
        require(ordered.isNotEmpty() && ordered.size == ordered.first().total && ordered.indices.all { ordered[it].index == it }) { "APDU bootstrap incomplete" }
        return ordered.flatMap { it.payload.asIterable() }.toByteArray()
    }

    fun hex(value: String): ByteArray {
        require(value.length % 2 == 0 && value.matches(Regex("[0-9A-Fa-f]+")))
        return ByteArray(value.length / 2) { index -> value.substring(index * 2, index * 2 + 2).toInt(16).toByte() }
    }
}
