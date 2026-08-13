package com.myuniverse.app.encounter.ble

import android.os.ParcelUuid
import com.myuniverse.app.encounter.protocol.ENCOUNTER_SERVICE_UUID
import java.util.UUID

object UniverseBleConstants {
    val SERVICE_UUID: UUID = UUID.fromString(ENCOUNTER_SERVICE_UUID)
    val SERVICE_PARCEL_UUID = ParcelUuid(SERVICE_UUID)
    val RX_UUID: UUID = UUID.fromString("6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5102")
    val TX_UUID: UUID = UUID.fromString("6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5103")
    val CCCD_UUID: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
}
