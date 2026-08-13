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
import com.myuniverse.app.encounter.protocol.EncounterNativeTransportState
import com.myuniverse.app.encounter.protocol.EncounterRole
import com.myuniverse.app.encounter.protocol.EncounterRoleRouting
import com.myuniverse.app.encounter.protocol.EncounterTransportGate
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
    private var nativeState = EncounterNativeTransportState()
    private var transportGeneration = 0L
    private val handler = Handler(Looper.getMainLooper())

    override fun load() {
        AppContextHolder.context = context.applicationContext
        EncounterSessionManager.eventSink = { name, payload -> activity.runOnUiThread { notifyListeners(name, JSObject(payload.toString())) } }
        EncounterDiagnostics.eventSink = { payload -> activity.runOnUiThread { notifyListeners("encounterDiagnosticsChanged", JSObject(payload.toString())) } }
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
            val localUniverseId = call.getString("localUniverseId") ?: return call.reject("localUniverseId is required")
            closeTransports()
            EncounterSessionManager.setLocalUniverseId(localUniverseId)
            val session = EncounterSessionManager.startReceiver()
            val generation = transportGeneration
            check(EncounterRoleRouting.startPlan(EncounterRole.RECEIVER).readerModeEnableCount == 1)
            var resolved = false
            val reader = UniverseNfcReader(activity, { bytes ->
                if (!isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) return@UniverseNfcReader
                try {
                    EncounterSessionManager.acceptBootstrap(bytes)
                    EncounterSessionManager.current()?.let { scheduleTimeout(it.sessionId, it.expiresAt) }
                    startScanner()
                } catch (error: Exception) { fail(error.message ?: "BOOTSTRAP_INVALID", error.message) }
            }, { code, message ->
                if (!isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) return@UniverseNfcReader
                if (!resolved) { resolved = true; call.reject(code) }
                fail(code, message)
            }, {
                if (!isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) return@UniverseNfcReader
                EncounterDiagnostics.success("ROLE_READY", "[Receiver] Encounter role ready")
                if (!resolved) { resolved = true; call.resolve(JSObject(session.asJson().toString())) }
            }, { enabled ->
                if (isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) updateNativeState(nativeState.copy(readerMode = enabled), "ReaderMode")
            })
            nfcReader = reader
            reader.requestStart()
            scheduleTimeout(session.sessionId, session.expiresAt)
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

    @PluginMethod fun getEncounterDiagnostics(call: PluginCall) = call.resolve(JSObject(EncounterDiagnostics.snapshot().toString()))

    @PluginMethod fun openSystemSettings(call: PluginCall) {
        val action = if (call.getString("kind") == "nfc") Settings.ACTION_NFC_SETTINGS else Settings.ACTION_BLUETOOTH_SETTINGS
        try { activity.startActivity(Intent(action)); call.resolve() } catch (error: Exception) { call.reject("Unable to open system settings", error) }
    }

    @PluginMethod fun updateRelationship(call: PluginCall) {
        val relationship = call.getObject("relationship") ?: return call.reject("relationship is required")
        val peerId = call.getString("peerId") ?: return call.reject("peerId is required")
        val initiatorUniverseId = call.getString("initiatorUniverseId") ?: return call.reject("initiatorUniverseId is required")
        val options = JSObject().apply { put("mode", "relationship_update"); put("peerUniverseId", peerId); put("relationship", relationship); put("peerHint", call.getObject("peerHint") ?: JSObject()); put("initiatorUniverseId", initiatorUniverseId) }
        if (!ensureReady(call, requireAdvertising = true)) return
        try { beginInitiator(JSONObject(options.toString()), call) } catch (error: Exception) { call.reject(error.message ?: "Unable to update relationship", error) }
    }

    override fun handleOnResume() {
        if (EncounterSessionManager.current()?.role == EncounterRole.INITIATOR && nfcReader != null) {
            failRoleInvariant("Initiator retained a Receiver NFC reader during Activity resume")
            return
        }
        if (EncounterSessionManager.current()?.role == EncounterRole.INITIATOR) EncounterDiagnostics.lifecycle("RESUMED")
        nfcReader?.onResume()
    }
    override fun handleOnPause() {
        if (EncounterSessionManager.current()?.role == EncounterRole.INITIATOR) EncounterDiagnostics.lifecycle("PAUSED")
        nfcReader?.onPause()
    }
    override fun handleOnDestroy() { closeTransports(); EncounterSessionManager.cancel(); EncounterSessionManager.eventSink = null; EncounterDiagnostics.eventSink = null }

    private fun startGattServer(generation: Long, sessionId: String, onReady: () -> Unit, onStartError: (String) -> Unit) {
        if (!requireRole(EncounterRole.INITIATOR, "startGattServer")) return
        val server = UniverseGattServer(
            context,
            {
                if (!isActiveTransport(generation, sessionId, EncounterRole.INITIATOR)) return@UniverseGattServer
                if (!updateNativeState(nativeState.copy(gattServer = true), "GATT server ready")) return@UniverseGattServer
                EncounterDiagnostics.success("GATT_SERVER_READY", "[Initiator] GATT server ready")
                onReady()
            },
            {
                if (!isActiveTransport(generation, sessionId, EncounterRole.INITIATOR)) return@UniverseGattServer
                advertiser?.stop()
                updateNativeState(nativeState.copy(bleAdvertise = false), "GATT connected")
                EncounterDiagnostics.success("BLE_GATT_CONNECTED", "[Initiator] GATT connected")
                EncounterSessionManager.markBleConnected()
            },
            { if (isActiveTransport(generation, sessionId, EncounterRole.INITIATOR)) handleIncoming(it, true) },
            { code -> if (isActiveTransport(generation, sessionId, EncounterRole.INITIATOR)) onStartError(code) },
        )
        gattServer = server
        server.start()
    }

    private fun startScanner() {
        if (!requireRole(EncounterRole.RECEIVER, "startBleScan")) return
        if (!EncounterTransportGate.mayStartBleScan(EncounterSessionManager.bootstrapValidated())) return fail("BOOTSTRAP_INVALID", "BLE scan was requested before bootstrap validation")
        val session = EncounterSessionManager.current() ?: return fail("encounter_inactive")
        val generation = transportGeneration
        val token = EncounterSessionManager.token() ?: return fail("session_token_missing")
        val nextScanner = UniverseBleScanner(context, { device ->
            if (!isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) return@UniverseBleScanner
            updateNativeState(nativeState.copy(bleScan = false), "BLE advertisement found")
            EncounterDiagnostics.success("BLE_ADVERTISEMENT_FOUND", "[Receiver] BLE advertisement found")
            EncounterDiagnostics.pending("BLE_GATT_CONNECTING", "[Receiver] GATT connecting")
            if (!updateNativeState(nativeState.copy(gattClient = true), "GATT client connecting")) return@UniverseBleScanner
            val client = UniverseGattClient(context, {
                if (!isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) return@UniverseGattClient
                EncounterSessionManager.markBleConnected()
                gattClient?.send(EncounterSessionManager.receiverHello().toString().toByteArray(StandardCharsets.UTF_8))
            }, { if (isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) handleIncoming(it, false) }, { code -> if (isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) fail(code) }, { stage ->
                if (!isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) return@UniverseGattClient
                when (stage) {
                    "connected" -> EncounterDiagnostics.success("BLE_GATT_CONNECTED", "[Receiver] GATT connected")
                    "services" -> EncounterDiagnostics.success("BLE_SERVICES_DISCOVERED", "[Receiver] GATT services discovered")
                    "notifications" -> EncounterDiagnostics.success("BLE_NOTIFICATIONS_READY", "[Receiver] GATT notifications ready")
                }
            })
            gattClient = client
            client.connect(device)
        }, { code -> if (isActiveTransport(generation, session.sessionId, EncounterRole.RECEIVER)) fail(code) })
        scanner = nextScanner
        if (nextScanner.start(token) && updateNativeState(nativeState.copy(bleScan = true), "BLE scan started")) {
            EncounterDiagnostics.success("BLE_SCAN_STARTED", "[Receiver] BLE scan started")
        }
    }

    private fun handleIncoming(bytes: ByteArray, initiatorSide: Boolean) {
        try {
            val json = JSONObject(String(bytes, StandardCharsets.UTF_8))
            when (json.optString("type")) {
                "NATIVE_HELLO" -> {
                    require(initiatorSide)
                    EncounterSessionManager.acceptReceiverHello(json)
                    gattServer?.send(JSONObject().put("type", "NATIVE_HELLO_ACK").put("sessionId", json.getString("sessionId")).toString().toByteArray(StandardCharsets.UTF_8)) {
                        val session = EncounterSessionManager.current()
                        if (session?.mode != "existing_peer_sync") session?.relationshipProposal?.let { proposal -> sendSecure("PROPOSAL", JSONObject().put("relationship", proposal)) }
                    }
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
        when (type) {
            "PROPOSAL" -> EncounterDiagnostics.success("PROPOSAL_RECEIVED", "[Receiver] Proposal received")
            "PUBLIC_PROFILE", "SYNC_PROFILE" -> EncounterDiagnostics.success("PUBLIC_PROFILE_RECEIVED", "[Encounter] Public profile received")
            "COMMIT_READY", "COMMIT" -> EncounterDiagnostics.success("COMMIT_STARTED", "[Encounter] Commit started")
            "COMMIT_ACK" -> if (payload.optBoolean("final")) { EncounterDiagnostics.success("COMMIT_COMPLETED", "[Encounter] Commit completed"); EncounterDiagnostics.complete() }
        }
        val event = when (type) {
            "PROPOSAL" -> "proposalReceived"
            "PROPOSAL_ACCEPT" -> "relationshipAccepted"
            "PROPOSAL_DECLINE" -> "relationshipDeclined"
            "PUBLIC_PROFILE", "SYNC_PROFILE" -> "transferProgress"
            "SYNC_COMPLETE" -> "syncCompleted"
            "ERROR" -> "encounterError"
            else -> "encounterStateChanged"
        }
        val value = JSObject().put("messageType", type).put("payload", JSObject(payload.toString()))
        if (type == "PROPOSAL") value.put("proposal", JSObject(payload.optJSONObject("relationship")?.toString() ?: "{}"))
        notifyListeners(event, value)
    }

    private fun sendSecure(type: String, payload: JSONObject, onComplete: (() -> Unit)? = null) {
        if (type == "COMMIT_READY" || type == "COMMIT") EncounterDiagnostics.success("COMMIT_STARTED", "[Encounter] Commit started")
        if (type == "COMMIT_ACK" && payload.optBoolean("final")) { EncounterDiagnostics.success("COMMIT_COMPLETED", "[Encounter] Commit completed"); EncounterDiagnostics.complete() }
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
        handler.postDelayed({ if (EncounterSessionManager.current()?.sessionId == sessionId) fail("session_expired") }, maxOf(0, expiresAt - System.currentTimeMillis()))
    }

    private fun beginInitiator(options: JSONObject, call: PluginCall) {
        closeTransports()
        EncounterSessionManager.setLocalUniverseId(options.getString("initiatorUniverseId"))
        val session = EncounterSessionManager.startInitiator(options)
        val generation = transportGeneration
        check(EncounterRoleRouting.startPlan(EncounterRole.INITIATOR).readerModeEnableCount == 0)
        nativeState = EncounterNativeTransportState(hceSession = true)
        EncounterDiagnostics.updateNativeState(nativeState)
        EncounterDiagnostics.success("HCE_SERVICE_READY", "[Initiator] HCE service ready for active session")
        EncounterDiagnostics.success("HCE_READY", "[Initiator] HCE ready for active session")
        var resolved = false
        val startFailure: (String) -> Unit = { code ->
            if (!resolved) { resolved = true; call.reject(EncounterErrorCodes.normalize(code)) }
            fail(code)
        }
        scheduleTimeout(session.sessionId, session.expiresAt)
        startGattServer(generation, session.sessionId, {
            val nextAdvertiser = UniverseBleAdvertiser(context, {
                if (!isActiveTransport(generation, session.sessionId, EncounterRole.INITIATOR)) return@UniverseBleAdvertiser
                if (!updateNativeState(nativeState.copy(bleAdvertise = true), "BLE advertiser ready")) return@UniverseBleAdvertiser
                EncounterDiagnostics.success("BLE_ADVERTISER_READY", "[Initiator] BLE advertiser ready")
                if (!resolved && EncounterRoleRouting.ready(EncounterRole.INITIATOR, nativeState)) {
                    resolved = true
                    EncounterDiagnostics.success("ROLE_READY", "[Initiator] HCE, advertiser and GATT server ready")
                    call.resolve(JSObject(session.asJson().toString()))
                }
            }, { code -> if (isActiveTransport(generation, session.sessionId, EncounterRole.INITIATOR)) startFailure(code) })
            advertiser = nextAdvertiser
            nextAdvertiser.start(EncounterSessionManager.token()!!)
        }, startFailure)
    }

    private fun fail(code: String, message: String? = null) { val normalized = EncounterErrorCodes.normalize(code); EncounterDiagnostics.fail(normalized, message); EncounterSessionManager.fail(normalized); closeTransports() }
    private fun failRoleInvariant(message: String) = fail("ROLE_INVARIANT_VIOLATION", message)
    private fun requireRole(expected: EncounterRole, operation: String): Boolean {
        val actual = EncounterSessionManager.current()?.role
        if (actual == expected) return true
        failRoleInvariant("$operation requires $expected but active role is ${actual ?: "NONE"}")
        return false
    }
    private fun updateNativeState(next: EncounterNativeTransportState, operation: String): Boolean {
        nativeState = next
        EncounterDiagnostics.updateNativeState(next)
        val role = EncounterSessionManager.current()?.role ?: return true
        val violation = EncounterRoleRouting.violation(role, next) ?: return true
        failRoleInvariant("$operation violated $role: $violation")
        return false
    }
    private fun isActiveTransport(generation: Long, sessionId: String, role: EncounterRole): Boolean {
        val session = EncounterSessionManager.current()
        return generation == transportGeneration && session?.sessionId == sessionId && session.role == role
    }
    private fun closeTransports() {
        transportGeneration += 1
        nfcReader?.stop(); nfcReader = null
        scanner?.stop(); scanner = null
        advertiser?.stop(); advertiser = null
        gattClient?.close(); gattClient = null
        gattServer?.close(); gattServer = null
        nativeState = EncounterNativeTransportState()
        EncounterDiagnostics.updateNativeState(nativeState)
    }
}
