package com.myuniverse.app.encounter

import android.Manifest
import android.bluetooth.BluetoothManager
import android.content.pm.PackageManager
import android.nfc.NfcAdapter
import android.content.Intent
import android.provider.Settings
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.myuniverse.app.encounter.ble.UniverseBleAdvertiser
import com.myuniverse.app.encounter.ble.UniverseBleScanner
import com.myuniverse.app.encounter.ble.UniverseGattClient
import com.myuniverse.app.encounter.ble.UniverseGattServer
import com.myuniverse.app.encounter.nfc.UniverseNfcReader
import com.myuniverse.app.encounter.protocol.EncounterCapabilityRules
import java.nio.charset.StandardCharsets
import org.json.JSONObject

@CapacitorPlugin(
    name = "UniverseEncounter",
    permissions = [
        Permission(alias = "nearbyInitiatorModern", strings = [Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT]),
        Permission(alias = "nearbyReceiverModern", strings = [Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT]),
        Permission(alias = "nearbyLegacy", strings = [Manifest.permission.ACCESS_FINE_LOCATION]),
    ],
)
class UniverseEncounterPlugin : Plugin() {
    private var nfcReader: UniverseNfcReader? = null
    private var advertiser: UniverseBleAdvertiser? = null
    private var scanner: UniverseBleScanner? = null
    private var gattServer: UniverseGattServer? = null
    private var gattClient: UniverseGattClient? = null
    private val handler = Handler(Looper.getMainLooper())

    override fun load() {
        EncounterSessionManager.eventSink = { name, payload -> activity.runOnUiThread { notifyListeners(name, JSObject(payload.toString())) } }
    }

    @PluginMethod fun getCapabilities(call: PluginCall) = call.resolve(capabilities())

    @PluginMethod fun requestEncounterPermissions(call: PluginCall) {
        val initiator = call.getString("role") == "initiator"
        if (permissionsGranted(initiator)) return call.resolve(capabilities())
        requestPermissionForAlias(EncounterCapabilityRules.runtimePermissionGroup(Build.VERSION.SDK_INT, initiator), call, "permissionCallback")
    }

    @PermissionCallback private fun permissionCallback(call: PluginCall) = call.resolve(capabilities())

    @PluginMethod fun startInitiator(call: PluginCall) {
        if (!ensureReady(call, requireAdvertising = true)) return
        try {
            beginInitiator(JSONObject(call.data.toString()), call)
        } catch (error: Exception) { call.reject(error.message ?: "Unable to start encounter", error) }
    }

    @PluginMethod fun startReceiver(call: PluginCall) {
        if (!ensureReady(call, requireAdvertising = false)) return
        try {
            val session = EncounterSessionManager.startReceiver()
            nfcReader = UniverseNfcReader(activity, { bytes ->
                try {
                    EncounterSessionManager.acceptBootstrap(bytes)
                    EncounterSessionManager.current()?.let { scheduleTimeout(it.sessionId, it.expiresAt) }
                    startScanner()
                } catch (error: Exception) { fail(error.message ?: "nfc_bootstrap_failed") }
            }, ::fail).also { it.start() }
            scheduleTimeout(session.sessionId, session.expiresAt)
            call.resolve(JSObject(session.asJson().toString()))
        } catch (error: Exception) { call.reject(error.message ?: "Unable to receive encounter", error) }
    }

    @PluginMethod fun respondToProposal(call: PluginCall) {
        val accept = call.getBoolean("accept") ?: false
        try {
            val session = EncounterSessionManager.current() ?: return call.reject("Encounter inactive")
            if (!accept) {
                sendSecure("PROPOSAL_DECLINE", JSONObject().put("accepted", false)) {
                    activity.runOnUiThread {
                        notifyListeners("relationshipDeclined", JSObject().put("sessionId", session.sessionId))
                        closeTransports()
                        EncounterSessionManager.cancel()
                    }
                }
                call.resolve(JSObject(session.asJson().toString()))
                return
            }
            sendSecure("PROPOSAL_ACCEPT", JSONObject().put("accepted", true))
            call.resolve(JSObject(session.asJson().toString()))
        } catch (error: Exception) { call.reject(error.message ?: "Unable to respond", error) }
    }

    @PluginMethod fun sendSecureMessage(call: PluginCall) {
        try {
            val type = call.getString("messageType") ?: return call.reject("messageType is required")
            val payload = call.getObject("payload") ?: JSObject()
            sendSecure(type, JSONObject(payload.toString()))
            call.resolve()
        } catch (error: Exception) { call.reject(error.message ?: "Secure transfer failed", error) }
    }

    @PluginMethod fun cancelEncounter(call: PluginCall) { closeTransports(); EncounterSessionManager.cancel(); call.resolve() }

    @PluginMethod fun getEncounterState(call: PluginCall) {
        val session = EncounterSessionManager.current()
        call.resolve(JSObject().apply { if (session != null) put("session", JSObject(session.asJson().toString())) })
    }

    @PluginMethod fun openSystemSettings(call: PluginCall) {
        val action = if (call.getString("kind") == "nfc") Settings.ACTION_NFC_SETTINGS else Settings.ACTION_BLUETOOTH_SETTINGS
        try { activity.startActivity(Intent(action)); call.resolve() } catch (error: Exception) { call.reject("Unable to open system settings", error) }
    }

    @PluginMethod fun updateRelationship(call: PluginCall) {
        val relationship = call.getObject("relationship") ?: return call.reject("relationship is required")
        val peerId = call.getString("peerId") ?: return call.reject("peerId is required")
        val options = JSObject().apply { put("mode", "relationship_update"); put("peerUniverseId", peerId); put("relationship", relationship); put("peerHint", call.getObject("peerHint") ?: JSObject()) }
        if (!ensureReady(call, requireAdvertising = true)) return
        try { beginInitiator(JSONObject(options.toString()), call) } catch (error: Exception) { call.reject(error.message ?: "Unable to update relationship", error) }
    }

    override fun handleOnStop() { closeTransports(); EncounterSessionManager.cancel() }
    override fun handleOnDestroy() { closeTransports(); EncounterSessionManager.cancel(); EncounterSessionManager.eventSink = null }

    private fun startGattServer(onReady: () -> Unit) {
        gattServer = UniverseGattServer(
            context,
            onReady,
            { advertiser?.stop(); EncounterSessionManager.markBleConnected() },
            { handleIncoming(it, true) },
            ::fail,
        ).also { it.start() }
    }

    private fun startScanner() {
        val token = EncounterSessionManager.token() ?: return fail("session_token_missing")
        scanner = UniverseBleScanner(context, { device ->
            gattClient = UniverseGattClient(context, {
                EncounterSessionManager.markBleConnected()
                gattClient?.send(EncounterSessionManager.receiverHello().toString().toByteArray(StandardCharsets.UTF_8))
            }, { handleIncoming(it, false) }, ::fail).also { it.connect(device) }
        }, ::fail).also { it.start(token) }
    }

    private fun handleIncoming(bytes: ByteArray, initiatorSide: Boolean) {
        try {
            val json = JSONObject(String(bytes, StandardCharsets.UTF_8))
            when (json.optString("type")) {
                "NATIVE_HELLO" -> {
                    require(initiatorSide)
                    EncounterSessionManager.acceptReceiverHello(json)
                    gattServer?.send(JSONObject().put("type", "NATIVE_HELLO_ACK").put("sessionId", json.getString("sessionId")).toString().toByteArray(StandardCharsets.UTF_8))
                }
                "NATIVE_HELLO_ACK" -> EncounterSessionManager.markReceiverSecure()
                else -> {
                    val (type, payload) = EncounterSessionManager.decryptEnvelope(json)
                    dispatchProtocolEvent(type, payload)
                }
            }
        } catch (error: Exception) { fail(if (error.message?.contains("Tag mismatch", true) == true) "gcm_authentication_failed" else "secure_message_invalid") }
    }

    private fun dispatchProtocolEvent(type: String, payload: JSONObject) {
        val event = when (type) {
            "PROPOSAL" -> "proposalReceived"
            "PROPOSAL_ACCEPT" -> "relationshipAccepted"
            "PROPOSAL_DECLINE" -> "relationshipDeclined"
            "PUBLIC_PROFILE", "SYNC_PROFILE" -> "transferProgress"
            "SYNC_COMPLETE" -> "syncCompleted"
            "ERROR" -> "encounterError"
            else -> "encounterStateChanged"
        }
        notifyListeners(event, JSObject().put("messageType", type).put("payload", JSObject(payload.toString())))
    }

    private fun sendSecure(type: String, payload: JSONObject, onComplete: (() -> Unit)? = null) {
        val bytes = EncounterSessionManager.encryptMessage(type, payload).toString().toByteArray(StandardCharsets.UTF_8)
        val session = EncounterSessionManager.current() ?: error("encounter_inactive")
        if (session.role.name == "INITIATOR") gattServer?.send(bytes, onComplete) ?: error("ble_not_connected") else gattClient?.send(bytes, onComplete) ?: error("ble_not_connected")
    }

    private fun ensureReady(call: PluginCall, requireAdvertising: Boolean): Boolean {
        val value = capabilities()
        if (value.getBoolean("nfcAvailable", false) != true) { call.reject("nfc_unavailable"); return false }
        if (value.getBoolean("nfcEnabled", false) != true) { call.reject("nfc_disabled"); return false }
        if (requireAdvertising && value.getBoolean("hceSupported", false) != true) { call.reject("hce_unsupported"); return false }
        if (value.getBoolean("bluetoothAvailable", false) != true) { call.reject("bluetooth_unavailable"); return false }
        if (value.getBoolean("bluetoothEnabled", false) != true) { call.reject("bluetooth_disabled"); return false }
        if (requireAdvertising && value.getBoolean("bleAdvertisingSupported", false) != true) { call.reject("ble_advertising_unsupported"); return false }
        if (!permissionsGranted(requireAdvertising)) { call.reject("nearby_permission_denied"); return false }
        return true
    }

    private fun capabilities(): JSObject {
        val manager = context.getSystemService(android.content.Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter = manager?.adapter
        val nfc = NfcAdapter.getDefaultAdapter(context)
        val packageManager = context.packageManager
        val initiatorMissingValues = missingPermissions(true)
        val receiverMissingValues = missingPermissions(false)
        val missing = JSArray().also { array -> initiatorMissingValues.forEach { array.put(it) } }
        val initiatorMissing = JSArray().also { array -> initiatorMissingValues.forEach { array.put(it) } }
        val receiverMissing = JSArray().also { array -> receiverMissingValues.forEach { array.put(it) } }
        val bluetoothEnabled = try { adapter?.isEnabled == true } catch (_: SecurityException) { false }
        val advertising = try { adapter?.isMultipleAdvertisementSupported == true && adapter.bluetoothLeAdvertiser != null } catch (_: SecurityException) { false }
        return JSObject().apply {
            put("nfcAvailable", nfc != null && packageManager.hasSystemFeature(PackageManager.FEATURE_NFC))
            put("nfcEnabled", nfc?.isEnabled == true)
            put("hceSupported", packageManager.hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION))
            put("bluetoothAvailable", adapter != null && packageManager.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE))
            put("bluetoothEnabled", bluetoothEnabled)
            put("bleAdvertisingSupported", advertising)
            put("permissionsGranted", initiatorMissing.length() == 0)
            put("missingPermissions", missing)
            put("initiatorPermissionsGranted", initiatorMissing.length() == 0)
            put("receiverPermissionsGranted", receiverMissing.length() == 0)
            put("missingInitiatorPermissions", initiatorMissing)
            put("missingReceiverPermissions", receiverMissing)
        }
    }

    private fun requiredRuntimePermissions(initiator: Boolean): List<String> = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        buildList { add(Manifest.permission.BLUETOOTH_SCAN); add(Manifest.permission.BLUETOOTH_CONNECT); if (initiator) add(Manifest.permission.BLUETOOTH_ADVERTISE) }
    } else listOf(Manifest.permission.ACCESS_FINE_LOCATION)
    private fun missingPermissions(initiator: Boolean): List<String> = requiredRuntimePermissions(initiator).filter { ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED }
    private fun permissionsGranted(initiator: Boolean): Boolean = missingPermissions(initiator).isEmpty()

    private fun scheduleTimeout(sessionId: String, expiresAt: Long) {
        handler.postDelayed({ if (EncounterSessionManager.current()?.sessionId == sessionId) { fail("session_expired"); closeTransports() } }, maxOf(0, expiresAt - System.currentTimeMillis()))
    }

    private fun beginInitiator(options: JSONObject, call: PluginCall) {
        val session = EncounterSessionManager.startInitiator(options)
        startGattServer {
            advertiser = UniverseBleAdvertiser(context, ::fail).also { it.start(EncounterSessionManager.token()!!) }
        }
        scheduleTimeout(session.sessionId, session.expiresAt)
        call.resolve(JSObject(session.asJson().toString()))
    }

    private fun fail(code: String) { EncounterSessionManager.fail(code); closeTransports() }
    private fun closeTransports() { nfcReader?.stop(); nfcReader = null; scanner?.stop(); scanner = null; advertiser?.stop(); advertiser = null; gattClient?.close(); gattClient = null; gattServer?.close(); gattServer = null }
}
