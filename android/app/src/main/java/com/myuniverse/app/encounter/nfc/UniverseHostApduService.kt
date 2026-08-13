package com.myuniverse.app.encounter.nfc

import android.nfc.cardemulation.HostApduService
import android.os.Bundle
import com.myuniverse.app.encounter.EncounterSessionManager
import com.myuniverse.app.encounter.EncounterDiagnostics

class UniverseHostApduService : HostApduService() {
    override fun processCommandApdu(commandApdu: ByteArray?, extras: Bundle?): ByteArray {
        val command = commandApdu ?: return ApduCodec.STATUS_INVALID
        return try {
            when {
                ApduCodec.isSelect(command) -> {
                    EncounterDiagnostics.success("AID_VALIDATED", "[HCE] SELECT AID validated")
                    val payload = EncounterSessionManager.activeBootstrap() ?: return ApduCodec.STATUS_INACTIVE
                    ApduCodec.encodeChunk(payload, 0)
                }
                ApduCodec.isSelectInstruction(command) -> {
                    EncounterDiagnostics.error("AID_VALIDATED", "SELECT_AID_REJECTED", "SELECT command did not match the configured AID bytes")
                    ApduCodec.STATUS_AID_NOT_FOUND
                }
                ApduCodec.readIndex(command) != null -> {
                    val payload = EncounterSessionManager.activeBootstrap() ?: return ApduCodec.STATUS_INACTIVE
                    ApduCodec.encodeChunk(payload, ApduCodec.readIndex(command)!!)
                }
                else -> ApduCodec.STATUS_INVALID
            }
        } catch (_: Exception) { ApduCodec.STATUS_INVALID }
    }

    override fun onDeactivated(reason: Int) = Unit
}
