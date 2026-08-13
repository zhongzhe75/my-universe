package com.myuniverse.app.encounter.nfc

import android.app.Activity
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.tech.IsoDep
import android.os.Bundle

class UniverseNfcReader(
    private val activity: Activity,
    private val onBootstrap: (ByteArray) -> Unit,
    private val onError: (String) -> Unit,
) : NfcAdapter.ReaderCallback {
    private val adapter = NfcAdapter.getDefaultAdapter(activity)

    fun start() {
        val extras = Bundle().apply { putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250) }
        adapter?.enableReaderMode(activity, this, NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK, extras)
    }

    fun stop() { activity.runOnUiThread { adapter?.disableReaderMode(activity) } }

    override fun onTagDiscovered(tag: Tag) {
        val iso = IsoDep.get(tag) ?: return onError("unsupported_nfc_tag")
        try {
            iso.connect()
            iso.timeout = 2_500
            val first = ApduCodec.decodeChunk(iso.transceive(ApduCodec.selectCommand()))
            val chunks = mutableListOf(first)
            for (index in 1 until first.total) chunks += ApduCodec.decodeChunk(iso.transceive(ApduCodec.readCommand(index)))
            stop()
            activity.runOnUiThread { onBootstrap(ApduCodec.reassemble(chunks)) }
        } catch (_: Exception) {
            activity.runOnUiThread { onError("nfc_bootstrap_failed") }
        } finally {
            try { iso.close() } catch (_: Exception) { }
        }
    }
}
