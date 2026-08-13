package com.myuniverse.app.encounter.nfc

import android.nfc.cardemulation.HostApduService
import android.os.Bundle
import com.myuniverse.app.encounter.EncounterSessionManager

class UniverseHostApduService : HostApduService() {
    override fun processCommandApdu(commandApdu: ByteArray?, extras: Bundle?): ByteArray {
        val command = commandApdu ?: return ApduCodec.STATUS_INVALID
        val payload = EncounterSessionManager.activeBootstrap() ?: return ApduCodec.STATUS_INACTIVE
        return try {
            when {
                ApduCodec.isSelect(command) -> ApduCodec.encodeChunk(payload, 0)
                ApduCodec.readIndex(command) != null -> ApduCodec.encodeChunk(payload, ApduCodec.readIndex(command)!!)
                else -> ApduCodec.STATUS_INVALID
            }
        } catch (_: Exception) { ApduCodec.STATUS_INVALID }
    }

    override fun onDeactivated(reason: Int) = Unit
}
