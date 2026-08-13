package com.myuniverse.app.encounter.protocol

import java.nio.charset.StandardCharsets
import org.json.JSONObject

object EncounterProtocolCodec {
    fun encodeBootstrap(value: JSONObject): ByteArray = value.toString().toByteArray(StandardCharsets.UTF_8)

    fun decodeBootstrap(value: ByteArray, now: Long = System.currentTimeMillis()): JSONObject {
        val json = JSONObject(String(value, StandardCharsets.UTF_8))
        require(json.optInt("protocolVersion", -1) == PROXIMITY_PROTOCOL_VERSION) { "version_mismatch" }
        require(json.optString("sessionId").isNotBlank()) { "invalid_session" }
        require(json.optString("initiatorNonce").isNotBlank()) { "invalid_nonce" }
        require(json.optString("initiatorEphemeralPublicKey").isNotBlank()) { "invalid_public_key" }
        require(json.optString("bleSessionToken").isNotBlank()) { "invalid_session_token" }
        require(json.optString("bleServiceId") == ENCOUNTER_SERVICE_UUID) { "invalid_service" }
        require(NativeTime.parse(json.getString("expiresAt")) > now) { "session_expired" }
        return json
    }

    fun secureEnvelope(
        sessionId: String,
        messageId: String,
        messageType: String,
        sequence: Int,
        iv: String,
        ciphertext: String,
    ): JSONObject = JSONObject().apply {
        put("protocolVersion", PROXIMITY_PROTOCOL_VERSION)
        put("sessionId", sessionId)
        put("messageId", messageId)
        put("messageType", messageType)
        put("sequence", sequence)
        put("iv", iv)
        put("ciphertext", ciphertext)
    }
}
