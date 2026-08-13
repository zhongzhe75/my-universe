package com.myuniverse.app.encounter

import com.myuniverse.app.encounter.crypto.EncounterCrypto
import com.myuniverse.app.encounter.protocol.ENCOUNTER_SERVICE_UUID
import com.myuniverse.app.encounter.protocol.EncounterProtocolCodec
import com.myuniverse.app.encounter.protocol.EncounterRole
import com.myuniverse.app.encounter.protocol.EncounterState
import com.myuniverse.app.encounter.protocol.NativeEncounterSession
import com.myuniverse.app.encounter.protocol.NativeTime
import com.myuniverse.app.encounter.protocol.EncounterSessionPolicy
import com.myuniverse.app.encounter.protocol.MessageSequenceGuard
import com.myuniverse.app.encounter.protocol.PROXIMITY_PROTOCOL_VERSION
import com.myuniverse.app.encounter.protocol.SESSION_TIMEOUT_MS
import com.myuniverse.app.encounter.protocol.TransportState
import java.nio.charset.StandardCharsets
import java.security.KeyPair
import java.util.UUID
import org.json.JSONObject

object EncounterSessionManager {
    private var session: NativeEncounterSession? = null
    private var localKeys: KeyPair? = null
    private var sessionKey: ByteArray? = null
    private var bootstrap: ByteArray? = null
    private var bleSessionToken: String? = null
    private var sequence = 0
    private val incomingSequence = MessageSequenceGuard()
    var eventSink: ((String, JSONObject) -> Unit)? = null

    @Synchronized fun startInitiator(options: JSONObject, now: Long = System.currentTimeMillis()): NativeEncounterSession {
        cancel(false)
        val keyPair = EncounterCrypto.generateEphemeralKeyPair()
        val nonce = EncounterCrypto.randomToken(24)
        val id = UUID.randomUUID().toString()
        val expires = EncounterSessionPolicy.expiresAt(now)
        val mode = options.optString("mode", "new_relationship")
        val next = NativeEncounterSession(id, EncounterRole.INITIATOR, mode, EncounterState.WAITING_FOR_NFC, now, expires, nonce, transportState = TransportState.NFC_ACTIVE)
        next.relationshipProposal = options.optJSONObject("relationship")
        next.peerHint = options.optJSONObject("peerHint")
        val token = EncounterCrypto.randomToken(12)
        val json = JSONObject().apply {
            put("protocolVersion", PROXIMITY_PROTOCOL_VERSION)
            put("sessionId", id)
            put("mode", mode)
            put("initiatorUniverseId", options.getString("initiatorUniverseId"))
            put("initiatorNonce", nonce)
            put("initiatorEphemeralPublicKey", EncounterCrypto.encodePublicKey(keyPair))
            put("initiatorHint", next.peerHint ?: JSONObject())
            put("bleServiceId", ENCOUNTER_SERVICE_UUID)
            put("bleSessionToken", token)
            put("expiresAt", NativeTime.format(expires))
        }
        json.put("integrity", EncounterProtocolCodec.bootstrapIntegrity(json))
        session = next; localKeys = keyPair; bootstrap = EncounterProtocolCodec.encodeBootstrap(json); bleSessionToken = token
        EncounterDiagnostics.begin(AppContextHolder.context, "INITIATOR", id)
        EncounterDiagnostics.success("ROLE_READY", "[Initiator] Encounter role ready")
        emitState()
        return next
    }

    @Synchronized fun startReceiver(now: Long = System.currentTimeMillis()): NativeEncounterSession {
        cancel(false)
        val next = NativeEncounterSession(UUID.randomUUID().toString(), EncounterRole.RECEIVER, "new_relationship", EncounterState.WAITING_FOR_NFC, now, EncounterSessionPolicy.expiresAt(now), EncounterCrypto.randomToken(24), transportState = TransportState.NFC_ACTIVE)
        session = next
        localKeys = EncounterCrypto.generateEphemeralKeyPair()
        EncounterDiagnostics.begin(AppContextHolder.context, "RECEIVER", next.sessionId)
        emitState()
        return next
    }

    @Synchronized fun acceptBootstrap(value: ByteArray): JSONObject {
        val json = EncounterProtocolCodec.decodeBootstrap(value)
        val current = session ?: error("encounter_inactive")
        require(current.role == EncounterRole.RECEIVER) { "invalid_role" }
        val replacement = NativeEncounterSession(
            json.getString("sessionId"), EncounterRole.RECEIVER, json.getString("mode"), EncounterState.BOOTSTRAP_RECEIVED,
            current.createdAt, NativeTime.parse(json.getString("expiresAt")), current.localNonce,
            transportState = TransportState.BOOTSTRAP_COMPLETE,
            peerHint = json.optJSONObject("initiatorHint"), relationshipProposal = null,
        )
        session = replacement
        EncounterDiagnostics.bindSession(replacement.sessionId)
        bleSessionToken = json.getString("bleSessionToken")
        val keys = localKeys ?: error("ephemeral_key_missing")
        EncounterDiagnostics.success("BOOTSTRAP_VALIDATED", "[Receiver] Bootstrap validated")
        EncounterDiagnostics.success("ECDH_STARTED", "[Receiver] ECDH started")
        sessionKey = EncounterCrypto.deriveSessionKey(keys, json.getString("initiatorEphemeralPublicKey"), replacement.sessionId, json.getString("initiatorNonce"), replacement.localNonce, PROXIMITY_PROTOCOL_VERSION)
        val identity = remoteIdentity(json)
        val localUniverseId = localUniverseId
        if (identity.getString("universeId") == localUniverseId) {
            EncounterDiagnostics.fail("SAME_UNIVERSE")
            error("same_universe")
        }
        EncounterDiagnostics.success("REMOTE_HINT_RECEIVED", "[Receiver] Remote identity hint received")
        eventSink?.invoke("peerDetected", JSONObject().apply { put("session", replacement.asJson()); put("remoteIdentity", identity) })
        emitState()
        return json
    }

    @Synchronized fun acceptReceiverHello(value: JSONObject) {
        val current = session ?: error("encounter_inactive")
        require(current.role == EncounterRole.INITIATOR && value.getString("sessionId") == current.sessionId) { "session_mismatch" }
        current.remoteNonce = value.getString("receiverNonce")
        sessionKey = EncounterCrypto.deriveSessionKey(localKeys ?: error("ephemeral_key_missing"), value.getString("receiverEphemeralPublicKey"), current.sessionId, current.localNonce, current.remoteNonce!!, PROXIMITY_PROTOCOL_VERSION)
        current.state = if (current.mode == "existing_peer_sync") EncounterState.EXCHANGING_PROFILES else EncounterState.AWAITING_PROPOSAL_RESPONSE
        current.transportState = TransportState.SECURE
        EncounterDiagnostics.success("SECURE_CHANNEL_ESTABLISHED", "[Initiator] Secure channel established")
        eventSink?.invoke("secureChannelEstablished", current.asJson())
        emitState()
    }

    @Synchronized fun receiverHello(): JSONObject {
        val current = session ?: error("encounter_inactive")
        require(current.role == EncounterRole.RECEIVER) { "invalid_role" }
        return JSONObject().apply {
            put("type", "NATIVE_HELLO")
            put("protocolVersion", PROXIMITY_PROTOCOL_VERSION)
            put("sessionId", current.sessionId)
            put("receiverNonce", current.localNonce)
            put("receiverEphemeralPublicKey", EncounterCrypto.encodePublicKey(localKeys ?: error("ephemeral_key_missing")))
        }
    }

    @Synchronized fun markBleConnected() {
        session?.transportState = TransportState.BLE_CONNECTED
        emitState()
    }

    @Synchronized fun markReceiverSecure() {
        val current = session ?: return
        current.state = if (current.mode == "existing_peer_sync") EncounterState.EXCHANGING_PROFILES else EncounterState.AWAITING_PROPOSAL_RESPONSE
        current.transportState = TransportState.SECURE
        EncounterDiagnostics.success("SECURE_CHANNEL_ESTABLISHED", "[Receiver] Secure channel established")
        eventSink?.invoke("secureChannelEstablished", current.asJson())
        emitState()
    }

    @Synchronized fun encryptMessage(messageType: String, payload: JSONObject): JSONObject {
        val current = activeOrThrow()
        val key = sessionKey ?: error("secure_channel_unavailable")
        val currentSequence = ++sequence
        val aad = "${current.sessionId}|$messageType|$currentSequence"
        val encrypted = EncounterCrypto.encrypt(key, payload.toString().toByteArray(StandardCharsets.UTF_8), aad.toByteArray(StandardCharsets.UTF_8))
        return EncounterProtocolCodec.secureEnvelope(current.sessionId, UUID.randomUUID().toString(), messageType, currentSequence, encrypted.iv, encrypted.ciphertext)
    }

    @Synchronized fun decryptEnvelope(value: JSONObject): Pair<String, JSONObject> {
        val current = activeOrThrow()
        require(value.getInt("protocolVersion") == PROXIMITY_PROTOCOL_VERSION && value.getString("sessionId") == current.sessionId) { "secure_envelope_mismatch" }
        val messageType = value.getString("messageType")
        val incomingSequence = value.getInt("sequence")
        this.incomingSequence.accept(incomingSequence)
        val aad = "${current.sessionId}|$messageType|$incomingSequence"
        val plaintext = EncounterCrypto.decrypt(sessionKey ?: error("secure_channel_unavailable"), value.getString("iv"), value.getString("ciphertext"), aad.toByteArray(StandardCharsets.UTF_8))
        return messageType to JSONObject(String(plaintext, StandardCharsets.UTF_8))
    }

    @Synchronized fun activeBootstrap(): ByteArray? = if (session?.role == EncounterRole.INITIATOR && !expired()) bootstrap?.clone() else null
    @Synchronized fun token(): String? = bleSessionToken
    @Synchronized fun bootstrapValidated(): Boolean = session?.transportState == TransportState.BOOTSTRAP_COMPLETE || session?.transportState == TransportState.BLE_SCANNING || session?.transportState == TransportState.BLE_CONNECTED || session?.transportState == TransportState.SECURE
    @Synchronized fun current(): NativeEncounterSession? { if (expired()) expire(); return session }

    @Synchronized fun cancel(emit: Boolean = true) {
        clearEphemeral()
        if (emit) session?.let { it.state = EncounterState.CANCELLED; it.transportState = TransportState.CLOSED; emitState() }
        session = null
    }

    @Synchronized fun fail(code: String) {
        session?.let { it.state = EncounterState.ERROR; it.transportState = TransportState.CLOSED; it.errorCode = code }
        eventSink?.invoke("encounterError", JSONObject().apply { put("code", code) })
        emitState()
        clearEphemeral()
    }

    private fun activeOrThrow(): NativeEncounterSession {
        if (expired()) { expire(); error("session_expired") }
        return session ?: error("encounter_inactive")
    }
    private fun expired(): Boolean = session?.let { EncounterSessionPolicy.isExpired(it.expiresAt, System.currentTimeMillis()) } ?: false
    private fun expire() { session?.let { it.state = EncounterState.EXPIRED; it.transportState = TransportState.CLOSED }; emitState(); clearEphemeral() }
    private fun clearEphemeral() {
        sessionKey?.fill(0)
        sessionKey = null
        localKeys = null
        bootstrap = null
        bleSessionToken = null
        sequence = 0
        incomingSequence.reset()
    }
    private fun emitState() { session?.let { eventSink?.invoke("encounterStateChanged", it.asJson()) } }

    @Volatile private var localUniverseId: String? = null
    @Synchronized fun setLocalUniverseId(value: String) { localUniverseId = value }

    private fun remoteIdentity(json: JSONObject): JSONObject {
        val universeId = json.optString("initiatorUniverseId").takeIf { it.isNotBlank() } ?: error("remote_identity_missing")
        val hint = json.optJSONObject("initiatorHint") ?: error("peer_hint_missing")
        val fingerprint = hint.optString("universeFingerprint").takeIf { it.isNotBlank() } ?: error("peer_hint_missing")
        return JSONObject().put("universeId", universeId).put("fingerprint", fingerprint).apply {
            listOf("displayName", "zodiacId", "planetDesignation").forEach { key -> if (hint.has(key)) put(key, hint.get(key)) }
            put("source", "nfc_bootstrap")
        }
    }

}

object AppContextHolder {
    lateinit var context: android.content.Context
}
