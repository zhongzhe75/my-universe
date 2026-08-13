package com.myuniverse.app.encounter.protocol

import org.json.JSONObject

const val PROXIMITY_PROTOCOL_VERSION = 1
const val ENCOUNTER_SERVICE_UUID = "6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5101"
const val SESSION_TIMEOUT_MS = 105_000L

enum class EncounterRole { INITIATOR, RECEIVER }
enum class EncounterState {
    PREPARING, WAITING_FOR_NFC, BOOTSTRAP_RECEIVED, CONNECTING_SECURE_CHANNEL,
    AWAITING_PROPOSAL_RESPONSE, EXCHANGING_PROFILES, COMMIT_PENDING, COMMITTING,
    COMPLETED, DECLINED, CANCELLED, EXPIRED, ERROR,
}
enum class TransportState { IDLE, NFC_ACTIVE, BOOTSTRAP_COMPLETE, BLE_ADVERTISING, BLE_SCANNING, BLE_CONNECTED, SECURE, CLOSED }

data class NativeEncounterSession(
    val sessionId: String,
    val role: EncounterRole,
    val mode: String,
    var state: EncounterState,
    val createdAt: Long,
    val expiresAt: Long,
    val localNonce: String,
    var remoteNonce: String? = null,
    var transportState: TransportState = TransportState.IDLE,
    var peerHint: JSONObject? = null,
    var relationshipProposal: JSONObject? = null,
    var errorCode: String? = null,
) {
    fun asJson(): JSONObject = JSONObject().apply {
        put("sessionId", sessionId)
        put("role", role.name.lowercase())
        put("mode", mode)
        put("state", state.name.lowercase())
        put("createdAt", NativeTime.format(createdAt))
        put("expiresAt", NativeTime.format(expiresAt))
        put("localNonce", localNonce)
        remoteNonce?.let { put("remoteNonce", it) }
        put("transportState", transportState.name.lowercase())
        peerHint?.let { put("peerHint", it) }
        relationshipProposal?.let { put("relationshipProposal", it) }
        errorCode?.let { put("errorCode", it) }
    }
}
