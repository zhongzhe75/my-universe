package com.myuniverse.app.encounter.ble

import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Context
import java.util.ArrayDeque
import java.util.UUID

class UniverseGattServer(
    private val context: Context,
    private val onReady: () -> Unit,
    private val onConnected: () -> Unit,
    private val onMessage: (ByteArray) -> Unit,
    private val onError: (String) -> Unit,
) {
    private data class QueuedFrame(val bytes: ByteArray, val onComplete: (() -> Unit)?)
    private val accumulator = BleFrameAccumulator()
    private var server: BluetoothGattServer? = null
    private var device: BluetoothDevice? = null
    private var tx: BluetoothGattCharacteristic? = null
    private val outgoing = ArrayDeque<QueuedFrame>()
    private var inFlight: QueuedFrame? = null
    private var frameSize = 20

    private val callback = object : BluetoothGattServerCallback() {
        override fun onConnectionStateChange(remote: BluetoothDevice, status: Int, newState: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) { device = remote; onConnected() }
            else if (newState == BluetoothProfile.STATE_DISCONNECTED) device = null
        }

        override fun onServiceAdded(status: Int, service: BluetoothGattService) {
            if (status == BluetoothGatt.GATT_SUCCESS && service.uuid == UniverseBleConstants.SERVICE_UUID) onReady()
            else onError("ble_service_registration_failed")
        }

        override fun onMtuChanged(remote: BluetoothDevice, mtu: Int) { frameSize = maxOf(20, mtu - 3) }

        override fun onCharacteristicWriteRequest(remote: BluetoothDevice, requestId: Int, characteristic: BluetoothGattCharacteristic, preparedWrite: Boolean, responseNeeded: Boolean, offset: Int, value: ByteArray) {
            if (characteristic.uuid == UniverseBleConstants.RX_UUID && offset == 0 && !preparedWrite) {
                try { accumulator.accept(value)?.let(onMessage) } catch (_: Exception) { onError("ble_frame_invalid") }
            }
            if (responseNeeded) try { server?.sendResponse(remote, requestId, BluetoothGatt.GATT_SUCCESS, 0, null) } catch (_: SecurityException) { }
        }

        override fun onDescriptorWriteRequest(remote: BluetoothDevice, requestId: Int, descriptor: BluetoothGattDescriptor, preparedWrite: Boolean, responseNeeded: Boolean, offset: Int, value: ByteArray) {
            @Suppress("DEPRECATION")
            run { descriptor.value = value }
            if (responseNeeded) try { server?.sendResponse(remote, requestId, BluetoothGatt.GATT_SUCCESS, 0, null) } catch (_: SecurityException) { }
        }

        override fun onNotificationSent(remote: BluetoothDevice, status: Int) {
            val completed = inFlight
            inFlight = null
            if (status != BluetoothGatt.GATT_SUCCESS) onError("ble_notification_failed") else {
                completed?.onComplete?.invoke()
                sendNext()
            }
        }
    }

    fun start() {
        close()
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager ?: return onError("bluetooth_unavailable")
        try {
            server = manager.openGattServer(context, callback)
            if (server == null) return onError("ble_gatt_server_unavailable")
            val service = BluetoothGattService(UniverseBleConstants.SERVICE_UUID, BluetoothGattService.SERVICE_TYPE_PRIMARY)
            val rx = BluetoothGattCharacteristic(UniverseBleConstants.RX_UUID, BluetoothGattCharacteristic.PROPERTY_WRITE or BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE, BluetoothGattCharacteristic.PERMISSION_WRITE)
            val outgoingCharacteristic = BluetoothGattCharacteristic(UniverseBleConstants.TX_UUID, BluetoothGattCharacteristic.PROPERTY_NOTIFY, BluetoothGattCharacteristic.PERMISSION_READ)
            outgoingCharacteristic.addDescriptor(BluetoothGattDescriptor(UniverseBleConstants.CCCD_UUID, BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE))
            service.addCharacteristic(rx); service.addCharacteristic(outgoingCharacteristic)
            tx = outgoingCharacteristic
            if (server?.addService(service) != true) onError("ble_service_registration_failed")
        } catch (_: SecurityException) { onError("nearby_permission_denied") }
    }

    fun send(payload: ByteArray, onComplete: (() -> Unit)? = null) {
        val frames = BleFrameCodec.encode(UUID.randomUUID(), payload, frameSize)
        synchronized(outgoing) {
            frames.forEachIndexed { index, frame -> outgoing.add(QueuedFrame(frame, if (index == frames.lastIndex) onComplete else null)) }
            if (inFlight == null) sendNext()
        }
    }

    @Suppress("DEPRECATION")
    private fun sendNext() {
        val remote = device ?: return
        val characteristic = tx ?: return
        val queued = synchronized(outgoing) { outgoing.pollFirst() } ?: return
        inFlight = queued
        characteristic.value = queued.bytes
        try {
            if (server?.notifyCharacteristicChanged(remote, characteristic, false) != true) {
                inFlight = null
                onError("ble_notify_unavailable")
            }
        } catch (_: SecurityException) { inFlight = null; onError("nearby_permission_denied") }
    }

    fun close() {
        synchronized(outgoing) { outgoing.clear() }
        try { server?.close() } catch (_: SecurityException) { }
        server = null; device = null; tx = null; inFlight = null; frameSize = 20
    }
}
