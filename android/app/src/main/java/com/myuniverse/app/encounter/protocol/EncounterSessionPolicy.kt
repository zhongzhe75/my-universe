package com.myuniverse.app.encounter.protocol

object EncounterSessionPolicy {
    fun expiresAt(createdAt: Long): Long = createdAt + SESSION_TIMEOUT_MS
    fun isExpired(expiresAt: Long, now: Long): Boolean = now >= expiresAt
}

class MessageSequenceGuard {
    private var lastSequence = 0
    @Synchronized fun accept(sequence: Int) {
        require(sequence == lastSequence + 1) { "message_sequence_invalid" }
        lastSequence = sequence
    }
    @Synchronized fun reset() { lastSequence = 0 }
}

object EncounterCapabilityRules {
    fun runtimePermissionGroup(sdkInt: Int, initiator: Boolean): String = if (sdkInt >= 31) {
        if (initiator) "nearbyInitiatorModern" else "nearbyReceiverModern"
    } else "nearbyLegacy"
    fun encounterUsable(nfc: Boolean, nfcEnabled: Boolean, bluetooth: Boolean, bluetoothEnabled: Boolean, permissions: Boolean, advertisingRequired: Boolean, advertising: Boolean): Boolean =
        nfc && nfcEnabled && bluetooth && bluetoothEnabled && permissions && (!advertisingRequired || advertising)
}

object EncounterTransportGate {
    fun mayStartBleScan(bootstrapValidated: Boolean): Boolean = bootstrapValidated
}
