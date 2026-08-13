package com.myuniverse.app.encounter.ble

import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.util.Base64

class UniverseBleScanner(
    context: Context,
    private val onFound: (BluetoothDevice) -> Unit,
    private val onError: (String) -> Unit,
) {
    private val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
    private var callback: ScanCallback? = null

    fun start(sessionToken: String): Boolean {
        stop()
        val scanner = adapter?.bluetoothLeScanner ?: run { onError("ble_scanner_unavailable"); return false }
        val token = Base64.decode(sessionToken, Base64.NO_WRAP).copyOf(6)
        val filter = ScanFilter.Builder().setServiceData(UniverseBleConstants.SERVICE_PARCEL_UUID, token).build()
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
        val next = object : ScanCallback() {
            override fun onScanResult(callbackType: Int, result: ScanResult) { stop(); onFound(result.device) }
            override fun onScanFailed(errorCode: Int) = onError("ble_scan_$errorCode")
        }
        callback = next
        return try { scanner.startScan(listOf(filter), settings, next); true } catch (_: SecurityException) { onError("nearby_permission_denied"); false }
    }

    fun stop() {
        val current = callback ?: return
        try { adapter?.bluetoothLeScanner?.stopScan(current) } catch (_: SecurityException) { }
        callback = null
    }
}
