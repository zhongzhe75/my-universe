package com.myuniverse.app.encounter.protocol

import java.nio.charset.StandardCharsets
import org.json.JSONObject
import java.security.MessageDigest

object EncounterProtocolCodec {
    fun encodeBootstrap(value: JSONObject): ByteArray = value.toString().toByteArray(StandardCharsets.UTF_8)

    fun decodeBootstrap(value: ByteArray, now: Long = System.currentTimeMillis()): JSONObject {
        val json = JSONObject(String(value, StandardCharsets.UTF_8))
        require(json.optInt("protocolVersion", -1) == PROXIMITY_PROTOCOL_VERSION) { "version_mismatch" }
        require(json.optString("sessionId").isNotBlank()) { "invalid_session" }
        require(json.optString("initiatorUniverseId").isNotBlank()) { "remote_identity_missing" }
        require(json.optString("initiatorNonce").isNotBlank()) { "invalid_nonce" }
        require(json.optString("initiatorEphemeralPublicKey").isNotBlank()) { "invalid_public_key" }
        require(json.optString("bleSessionToken").isNotBlank()) { "invalid_session_token" }
        require(json.optString("bleServiceId") == ENCOUNTER_SERVICE_UUID) { "invalid_service" }
        require(NativeTime.parse(json.getString("expiresAt")) > now) { "bootstrap_expired" }
        val integrity = json.optString("integrity")
        val expected = bootstrapIntegrity(json)
        require(integrity.isNotBlank() && integrity == expected) { "invalid_integrity" }
        return json
    }

    fun bootstrapIntegrity(value: JSONObject): String {
        val hint = value.optJSONObject("initiatorHint") ?: JSONObject()
        val canonical = JSONObject().apply {
            put("protocolVersion", value.optInt("protocolVersion", -1))
            put("sessionId", value.optString("sessionId"))
            put("mode", value.optString("mode"))
            put("initiatorUniverseId", value.optString("initiatorUniverseId"))
            put("initiatorNonce", value.optString("initiatorNonce"))
            put("initiatorEphemeralPublicKey", value.optString("initiatorEphemeralPublicKey"))
            put("initiatorHint", JSONObject().apply {
                put("universeFingerprint", hint.optString("universeFingerprint"))
                for (key in listOf("displayName", "zodiacId", "planetDesignation")) if (hint.has(key)) put(key, hint.get(key))
            })
            put("bleServiceId", value.optString("bleServiceId"))
            put("bleSessionToken", value.optString("bleSessionToken"))
            put("expiresAt", value.optString("expiresAt"))
        }.toString()
        return MessageDigest.getInstance("SHA-256").digest(canonical.toByteArray(StandardCharsets.UTF_8)).joinToString("") { "%02x".format(it) }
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
