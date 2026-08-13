package com.myuniverse.app.encounter.ble

import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.content.Context
import android.util.Base64

class UniverseBleAdvertiser(
    context: Context,
    private val onStarted: () -> Unit,
    private val onError: (String) -> Unit,
) {
    private val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
    private var callback: AdvertiseCallback? = null

    fun start(sessionToken: String) {
        stop()
        val advertiser = adapter?.bluetoothLeAdvertiser ?: return onError("ble_advertising_unsupported")
        val token = Base64.decode(sessionToken, Base64.NO_WRAP).copyOf(6)
        val settings = AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY).setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_LOW).setConnectable(true).setTimeout(0).build()
        // Service data already carries the service UUID. Repeating it in the UUID
        // list would overflow the 31-byte legacy advertisement on some devices.
        val data = AdvertiseData.Builder().setIncludeDeviceName(false).setIncludeTxPowerLevel(false).addServiceData(UniverseBleConstants.SERVICE_PARCEL_UUID, token).build()
        val next = object : AdvertiseCallback() {
            override fun onStartSuccess(settingsInEffect: AdvertiseSettings) = onStarted()
            override fun onStartFailure(errorCode: Int) = onError("ble_advertise_$errorCode")
        }
        callback = next
        try { advertiser.startAdvertising(settings, data, next) } catch (_: SecurityException) { onError("nearby_permission_denied") }
    }

    fun stop() {
        val current = callback ?: return
        try { adapter?.bluetoothLeAdvertiser?.stopAdvertising(current) } catch (_: SecurityException) { }
        callback = null
    }
}
