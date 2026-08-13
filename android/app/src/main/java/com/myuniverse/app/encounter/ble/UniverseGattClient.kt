package com.myuniverse.app.encounter.ble

import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothProfile
import android.content.Context
import java.util.ArrayDeque
import java.util.UUID

class UniverseGattClient(
    private val context: Context,
    private val onConnected: () -> Unit,
    private val onMessage: (ByteArray) -> Unit,
    private val onError: (String) -> Unit,
    private val onStage: (String) -> Unit = {},
) {
    private data class QueuedFrame(val bytes: ByteArray, val onComplete: (() -> Unit)?)
    private val accumulator = BleFrameAccumulator()
    private var gatt: BluetoothGatt? = null
    private var rx: BluetoothGattCharacteristic? = null
    private val outgoing = ArrayDeque<QueuedFrame>()
    private var inFlight: QueuedFrame? = null
    private var frameSize = 20

    private val callback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(value: BluetoothGatt, status: Int, newState: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) {
                onStage("connected")
                try { if (!value.requestMtu(247)) value.discoverServices() } catch (_: SecurityException) { onError("nearby_permission_denied") }
            }
            else if (newState == BluetoothProfile.STATE_DISCONNECTED) onError("ble_disconnected")
        }

        override fun onMtuChanged(value: BluetoothGatt, mtu: Int, status: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS) frameSize = maxOf(20, mtu - 3)
            try { if (!value.discoverServices()) onError("ble_service_discovery_failed") } catch (_: SecurityException) { onError("nearby_permission_denied") }
        }

        override fun onServicesDiscovered(value: BluetoothGatt, status: Int) {
            if (status != BluetoothGatt.GATT_SUCCESS) return onError("ble_service_discovery_failed")
            val service: BluetoothGattService = value.getService(UniverseBleConstants.SERVICE_UUID) ?: return onError("ble_service_missing")
            onStage("services")
            rx = service.getCharacteristic(UniverseBleConstants.RX_UUID) ?: return onError("ble_rx_missing")
            val tx = service.getCharacteristic(UniverseBleConstants.TX_UUID) ?: return onError("ble_tx_missing")
            try {
                if (!value.setCharacteristicNotification(tx, true)) return onError("ble_notifications_unavailable")
                val descriptor = tx.getDescriptor(UniverseBleConstants.CCCD_UUID) ?: return onError("ble_cccd_missing")
                @Suppress("DEPRECATION")
                run {
                    descriptor.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                    if (!value.writeDescriptor(descriptor)) onError("ble_cccd_write_failed")
                }
            } catch (_: SecurityException) { onError("nearby_permission_denied") }
        }

        override fun onDescriptorWrite(value: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            if (descriptor.uuid != UniverseBleConstants.CCCD_UUID) return
            if (status == BluetoothGatt.GATT_SUCCESS) { onStage("notifications"); onConnected() } else onError("ble_cccd_write_failed")
        }

        @Deprecated("Deprecated in Android 13")
        override fun onCharacteristicChanged(value: BluetoothGatt, characteristic: BluetoothGattCharacteristic) { receive(characteristic.value) }
        override fun onCharacteristicChanged(value: BluetoothGatt, characteristic: BluetoothGattCharacteristic, bytes: ByteArray) { receive(bytes) }
        override fun onCharacteristicWrite(value: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
            val completed = inFlight
            inFlight = null
            if (status == BluetoothGatt.GATT_SUCCESS) { completed?.onComplete?.invoke(); sendNext() } else onError("ble_write_failed")
        }
    }

    private fun receive(frame: ByteArray) { try { accumulator.accept(frame)?.let(onMessage) } catch (_: Exception) { onError("ble_frame_invalid") } }

    fun connect(device: BluetoothDevice) {
        close()
        try { gatt = device.connectGatt(context, false, callback, BluetoothDevice.TRANSPORT_LE) } catch (_: SecurityException) { onError("nearby_permission_denied") }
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
        val characteristic = rx ?: return
        val queued = synchronized(outgoing) { outgoing.pollFirst() } ?: return
        inFlight = queued
        characteristic.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
        characteristic.value = queued.bytes
        try {
            if (gatt?.writeCharacteristic(characteristic) != true) {
                inFlight = null
                onError("ble_write_unavailable")
            }
        } catch (_: SecurityException) { inFlight = null; onError("nearby_permission_denied") }
    }

    fun close() {
        synchronized(outgoing) { outgoing.clear() }
        try { gatt?.disconnect(); gatt?.close() } catch (_: SecurityException) { }
        gatt = null; rx = null; inFlight = null; frameSize = 20
    }
}
