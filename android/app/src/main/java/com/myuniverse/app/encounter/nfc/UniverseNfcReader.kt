package com.myuniverse.app.encounter.nfc

import android.app.Activity
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.tech.IsoDep
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.myuniverse.app.encounter.EncounterDiagnostics

class UniverseNfcReader(
    private val activity: Activity,
    private val onBootstrap: (ByteArray) -> Unit,
    private val onError: (String, String?) -> Unit,
    private val onEnabled: () -> Unit,
    private val onReaderModeChanged: (Boolean) -> Unit,
) : NfcAdapter.ReaderCallback {
    private val adapter = NfcAdapter.getDefaultAdapter(activity)
    private val mainHandler = Handler(Looper.getMainLooper())
    @Volatile private var requested = false
    @Volatile private var enabled = false
    @Volatile private var processing = false

    fun requestStart() {
        requested = true
        EncounterDiagnostics.pending("NFC_READER_REQUESTED", "[Receiver] ReaderMode requested")
        enableIfResumed()
    }

    fun onResume() {
        EncounterDiagnostics.lifecycle("RESUMED")
        if (requested) enableIfResumed()
    }

    fun onPause() {
        EncounterDiagnostics.lifecycle("PAUSED", enabled)
        if (enabled) {
            try { adapter?.disableReaderMode(activity) } catch (_: Exception) { }
            enabled = false
            onReaderModeChanged(false)
        }
    }

    fun stop() {
        requested = false; processing = false
        activity.runOnUiThread {
            try { if (enabled) adapter?.disableReaderMode(activity) } catch (_: Exception) { }
            enabled = false
            onReaderModeChanged(false)
        }
    }

    private fun enableIfResumed() {
        mainHandler.post {
            if (!requested || enabled) return@post
            val resumed = (activity as? LifecycleOwner)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED)
                ?: (!activity.isFinishing && !activity.isDestroyed)
            if (!resumed) return@post
            EncounterDiagnostics.lifecycle("RESUMED")
            val current = adapter ?: return@post onError("NFC_UNAVAILABLE", "No NFC adapter")
            if (!current.isEnabled) return@post onError("NFC_DISABLED", "NFC is disabled")
            try {
                // Android HCE presents an ISO-DEP endpoint over NFC-A. Skipping NDEF avoids
                // platform tag probing/dispatch before our APDU SELECT. A short presence
                // interval keeps loss detection responsive without changing the APDU path.
                val extras = Bundle().apply { putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250) }
                current.enableReaderMode(
                    activity,
                    this,
                    NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK,
                    extras,
                )
                enabled = true
                onReaderModeChanged(true)
                EncounterDiagnostics.success("NFC_READER_ENABLED", "[Receiver] ReaderMode enabled")
                onEnabled()
            } catch (error: Exception) {
                EncounterDiagnostics.error("NFC_READER_ENABLED", "READER_MODE_ENABLE_FAILED", error.message)
                onError("READER_MODE_ENABLE_FAILED", error.message)
            }
        }
    }

    override fun onTagDiscovered(tag: Tag) {
        if (!enabled || processing) return
        processing = true
        EncounterDiagnostics.readerCallback()
        EncounterDiagnostics.success("NFC_TAG_DISCOVERED", "[Receiver] Tag discovered")
        val iso = IsoDep.get(tag)
        if (iso == null) {
            processing = false
            EncounterDiagnostics.error("ISODEP_AVAILABLE", "TAG_NOT_ISODEP")
            mainHandler.post { onError("TAG_NOT_ISODEP", "Discovered tag does not expose IsoDep") }
            return
        }
        EncounterDiagnostics.success("ISODEP_AVAILABLE", "[Receiver] IsoDep available")
        try {
            try { iso.connect() } catch (error: Exception) { throw ApduProtocolException("ISODEP_CONNECT_FAILED", error.message ?: "IsoDep connect failed") }
            EncounterDiagnostics.success("ISODEP_CONNECTED", "[Receiver] IsoDep connected")
            iso.timeout = 2_500
            EncounterDiagnostics.pending("SELECT_AID_SENT", "[Receiver] SELECT AID sent")
            val response = try { iso.transceive(ApduCodec.selectCommand()) } catch (error: Exception) { throw ApduProtocolException("SELECT_AID_FAILED", error.message ?: "SELECT transceive failed") }
            EncounterDiagnostics.success("SELECT_AID_SENT", "[Receiver] SELECT AID sent")
            EncounterDiagnostics.success("SELECT_AID_RESPONSE_RECEIVED", "[Receiver] SELECT AID response received")
            val first = ApduCodec.decodeChunk(response)
            EncounterDiagnostics.success("AID_VALIDATED", "[Receiver] SELECT AID accepted")
            val chunks = mutableListOf(first)
            for (index in 1 until first.total) chunks += ApduCodec.decodeChunk(iso.transceive(ApduCodec.readCommand(index)))
            val bootstrap = ApduCodec.reassemble(chunks)
            EncounterDiagnostics.success("BOOTSTRAP_RECEIVED", "[Receiver] Bootstrap received")
            stop()
            mainHandler.post { onBootstrap(bootstrap) }
        } catch (error: ApduProtocolException) {
            EncounterDiagnostics.error(if (error.code.startsWith("SELECT")) "AID_VALIDATED" else "ISODEP_CONNECTED", error.code, error.message)
            mainHandler.post { onError(error.code, error.message) }
        } catch (error: Exception) {
            EncounterDiagnostics.error("BOOTSTRAP_RECEIVED", "BOOTSTRAP_INVALID", error.message)
            mainHandler.post { onError("BOOTSTRAP_INVALID", error.message) }
        } finally {
            processing = false
            try { iso.close() } catch (_: Exception) { }
        }
    }
}
