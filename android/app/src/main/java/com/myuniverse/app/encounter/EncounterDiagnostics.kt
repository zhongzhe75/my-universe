package com.myuniverse.app.encounter

import android.content.Context
import android.os.Build
import android.util.Log
import com.myuniverse.app.R
import com.myuniverse.app.encounter.nfc.ApduCodec
import com.myuniverse.app.encounter.protocol.EncounterNativeTransportState
import com.myuniverse.app.encounter.protocol.NativeTime
import org.json.JSONArray
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser

object EncounterErrorCodes {
    fun normalize(raw: String): String = when {
        raw in STANDARD -> raw
        raw == "nfc_unavailable" -> "NFC_UNAVAILABLE"
        raw == "nfc_disabled" -> "NFC_DISABLED"
        raw == "unsupported_nfc_tag" -> "TAG_NOT_ISODEP"
        raw == "isodep_connect_failed" -> "ISODEP_CONNECT_FAILED"
        raw == "select_aid_failed" -> "SELECT_AID_FAILED"
        raw == "select_aid_rejected" -> "SELECT_AID_REJECTED"
        raw == "session_expired" || raw == "session_timeout" -> "SESSION_TIMEOUT"
        raw == "bootstrap_expired" -> "BOOTSTRAP_EXPIRED"
        raw == "same_universe" -> "SAME_UNIVERSE"
        raw == "invalid_role" || raw == "role_invariant_violation" -> "ROLE_INVARIANT_VIOLATION"
        raw.contains("bootstrap") || raw in setOf("version_mismatch", "invalid_session", "invalid_nonce", "invalid_public_key", "invalid_session_token", "invalid_service", "invalid_integrity") -> "BOOTSTRAP_INVALID"
        raw.startsWith("ble_scan") || raw == "ble_scanner_unavailable" -> "BLE_SCAN_FAILED"
        raw == "session_token_missing" || raw == "ble_not_found" -> "BLE_SESSION_NOT_FOUND"
        raw in setOf("ble_disconnected", "ble_write_failed", "ble_write_unavailable") -> "GATT_CONNECT_FAILED"
        raw.contains("service") || raw in setOf("ble_rx_missing", "ble_tx_missing") -> "GATT_SERVICE_NOT_FOUND"
        raw.contains("secure") || raw.contains("gcm") || raw.contains("authentication") -> "SECURE_CHANNEL_FAILED"
        raw.contains("identity") || raw == "peer_hint_missing" -> "REMOTE_IDENTITY_MISSING"
        else -> raw.uppercase()
    }

    val STANDARD = setOf(
        "NFC_UNAVAILABLE", "NFC_DISABLED", "READER_MODE_ENABLE_FAILED", "NFC_HANDOFF_FAILED",
        "TAG_NOT_ISODEP", "ISODEP_CONNECT_FAILED", "SELECT_AID_FAILED", "SELECT_AID_REJECTED",
        "BOOTSTRAP_INVALID", "BOOTSTRAP_EXPIRED", "BLE_SCAN_FAILED", "BLE_SESSION_NOT_FOUND",
        "GATT_CONNECT_FAILED", "GATT_SERVICE_NOT_FOUND", "SECURE_CHANNEL_FAILED",
        "REMOTE_IDENTITY_MISSING", "SAME_UNIVERSE", "ROLE_INVARIANT_VIOLATION", "SESSION_TIMEOUT",
    )
}

object EncounterDiagnostics {
    private const val TAG = "MyUniverseEncounter"
    private val stepOrder = listOf(
        "SESSION_CREATED", "ROLE_READY", "NFC_READER_REQUESTED", "NFC_READER_ENABLED", "HCE_SERVICE_READY", "HCE_READY",
        "NFC_TAG_DISCOVERED", "ISODEP_AVAILABLE", "ISODEP_CONNECTED", "SELECT_AID_SENT",
        "SELECT_AID_RESPONSE_RECEIVED", "AID_VALIDATED", "BOOTSTRAP_RECEIVED", "BOOTSTRAP_VALIDATED",
        "BLE_ADVERTISER_READY", "GATT_SERVER_READY", "BLE_SCAN_STARTED", "BLE_ADVERTISEMENT_FOUND", "BLE_GATT_CONNECTING", "BLE_GATT_CONNECTED",
        "BLE_SERVICES_DISCOVERED", "BLE_NOTIFICATIONS_READY", "ECDH_STARTED", "SECURE_CHANNEL_ESTABLISHED",
        "REMOTE_HINT_RECEIVED", "PROPOSAL_RECEIVED", "PUBLIC_PROFILE_RECEIVED", "COMMIT_STARTED", "COMMIT_COMPLETED",
    )
    private val steps = linkedMapOf<String, JSONObject>()
    private var role: String? = null
    private var sessionId: String? = null
    private var sessionStatus = "INACTIVE"
    private var lastError: JSONObject? = null
    private var configuredAid = ApduCodec.AID
    private var readerAid = ApduCodec.readerAid()
    private var hceAid = ApduCodec.AID
    private var nativeState = EncounterNativeTransportState()
    private var activityLifecycleState = "UNKNOWN"
    private var readerCallbackReceived = false
    private var readerCallbackCount = 0
    private var readerModeBeforePause: Boolean? = null
    var eventSink: ((JSONObject) -> Unit)? = null

    @Synchronized fun begin(context: Context, nextRole: String, nextSessionId: String) {
        steps.clear(); lastError = null
        role = nextRole.uppercase(); sessionId = nextSessionId; sessionStatus = "ACTIVE"
        nativeState = EncounterNativeTransportState()
        activityLifecycleState = "UNKNOWN"
        readerCallbackReceived = false
        readerCallbackCount = 0
        readerModeBeforePause = null
        configuredAid = configuredAid(context)
        readerAid = ApduCodec.readerAid(); hceAid = ApduCodec.AID
        success("SESSION_CREATED", "[Session] Created")
    }

    @Synchronized fun success(step: String, message: String = step) {
        record(step, "success", null, null)
        Log.i(TAG, message)
    }

    @Synchronized fun pending(step: String, message: String = step) {
        record(step, "pending", null, null)
        Log.i(TAG, message)
    }

    @Synchronized fun error(step: String, rawCode: String, message: String? = null) {
        val code = EncounterErrorCodes.normalize(rawCode)
        record(step, "error", code, message)
        lastError = JSONObject().put("code", code).put("timestamp", now()).also { if (!message.isNullOrBlank()) it.put("message", message) }
        Log.e(TAG, "[$step] $code${message?.let { ": $it" } ?: ""}")
    }

    @Synchronized fun fail(rawCode: String, message: String? = null) {
        val code = EncounterErrorCodes.normalize(rawCode)
        sessionStatus = "ERROR"
        lastError = JSONObject().put("code", code).put("timestamp", now()).also { if (!message.isNullOrBlank()) it.put("message", message) }
        Log.e(TAG, "[Session] $code${message?.let { ": $it" } ?: ""}")
        emit()
    }

    @Synchronized fun complete() { sessionStatus = "COMPLETED"; emit() }
    @Synchronized fun inactive() { sessionStatus = "INACTIVE"; emit() }
    @Synchronized fun bindSession(nextSessionId: String) { sessionId = nextSessionId; emit() }

    @Synchronized fun updateNativeState(next: EncounterNativeTransportState) {
        nativeState = next
        Log.i(TAG, "[Transport] reader=${next.readerMode} hce=${next.hceSession} advertise=${next.bleAdvertise} scan=${next.bleScan} gattServer=${next.gattServer} gattClient=${next.gattClient}")
        emit()
    }

    @Synchronized fun lifecycle(state: String, readerEnabledBeforeTransition: Boolean? = null) {
        activityLifecycleState = state.uppercase()
        if (state.equals("PAUSED", true)) readerModeBeforePause = readerEnabledBeforeTransition
        Log.i(TAG, "[Activity] lifecycle=$activityLifecycleState readerBeforePause=${readerModeBeforePause ?: false} callback=$readerCallbackReceived")
        emit()
    }

    @Synchronized fun readerCallback() {
        readerCallbackReceived = true
        readerCallbackCount += 1
        emit()
    }

    @Synchronized fun snapshot(): JSONObject = JSONObject().apply {
        put("transport", "NATIVE")
        role?.let { put("role", it) }
        put("session", sessionStatus)
        sessionId?.let { put("sessionId", it) }
        put("androidVersion", Build.VERSION.RELEASE ?: Build.VERSION.SDK_INT.toString())
        put("nativeState", JSONObject().apply {
            put("readerMode", nativeState.readerMode)
            put("hceSession", nativeState.hceSession)
            put("bleAdvertise", nativeState.bleAdvertise)
            put("bleScan", nativeState.bleScan)
            put("gattServer", nativeState.gattServer)
            put("gattClient", nativeState.gattClient)
        })
        put("activityLifecycleState", activityLifecycleState)
        put("readerCallbackReceived", readerCallbackReceived)
        put("readerCallbackCount", readerCallbackCount)
        readerModeBeforePause?.let { put("readerModeBeforePause", it) }
        put("steps", JSONArray().also { array -> stepOrder.mapNotNull(steps::get).forEach(array::put) })
        lastError?.let { put("lastError", JSONObject(it.toString())) }
        put("aid", JSONObject().apply {
            put("configuredAid", configuredAid)
            put("readerAid", readerAid)
            put("hceAid", hceAid)
            put("match", configuredAid.equals(readerAid, true) && readerAid.equals(hceAid, true))
        })
    }

    @Synchronized private fun record(step: String, status: String, code: String?, message: String?) {
        require(step in stepOrder) { "Unknown diagnostic step: $step" }
        steps[step] = JSONObject().put("name", step).put("status", status).put("timestamp", now()).also {
            code?.let { value -> it.put("errorCode", value) }
            message?.let { value -> it.put("errorMessage", value) }
        }
        emit()
    }

    private fun emit() { eventSink?.invoke(snapshot()) }
    private fun now(): String = NativeTime.format(System.currentTimeMillis())

    private fun configuredAid(context: Context): String {
        return try {
            val parser = context.resources.getXml(R.xml.universe_hce_service)
            var result = ApduCodec.AID
            var event = parser.eventType
            while (event != XmlPullParser.END_DOCUMENT) {
                if (event == XmlPullParser.START_TAG && parser.name == "aid-filter") {
                    result = parser.getAttributeValue("http://schemas.android.com/apk/res/android", "name") ?: ApduCodec.AID
                    break
                }
                event = parser.next()
            }
            result
        } catch (_: Exception) { ApduCodec.AID }
    }
}
