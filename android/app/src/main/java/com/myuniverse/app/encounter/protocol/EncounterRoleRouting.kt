package com.myuniverse.app.encounter.protocol

/** The only native start plan for an Encounter role. Plugin code executes this plan directly. */
data class EncounterRoleStartPlan(
    val readerModeEnableCount: Int,
    val hceStartCount: Int,
    val bleAdvertiseCount: Int,
    val gattServerCount: Int,
)

data class EncounterNativeTransportState(
    val readerMode: Boolean = false,
    val hceSession: Boolean = false,
    val bleAdvertise: Boolean = false,
    val bleScan: Boolean = false,
    val gattServer: Boolean = false,
    val gattClient: Boolean = false,
)

object EncounterRoleRouting {
    fun startPlan(role: EncounterRole): EncounterRoleStartPlan = when (role) {
        EncounterRole.INITIATOR -> EncounterRoleStartPlan(
            readerModeEnableCount = 0,
            hceStartCount = 1,
            bleAdvertiseCount = 1,
            gattServerCount = 1,
        )
        EncounterRole.RECEIVER -> EncounterRoleStartPlan(
            readerModeEnableCount = 1,
            hceStartCount = 0,
            bleAdvertiseCount = 0,
            gattServerCount = 0,
        )
    }

    /** Returns a reason whenever transports from both protocol roles are mixed. */
    fun violation(role: EncounterRole, state: EncounterNativeTransportState): String? = when (role) {
        EncounterRole.INITIATOR -> when {
            state.readerMode -> "INITIATOR_READER_MODE_ON"
            state.bleScan -> "INITIATOR_BLE_SCAN_ON"
            state.gattClient -> "INITIATOR_GATT_CLIENT_ON"
            else -> null
        }
        EncounterRole.RECEIVER -> when {
            state.hceSession -> "RECEIVER_HCE_SESSION_ON"
            state.bleAdvertise -> "RECEIVER_BLE_ADVERTISE_ON"
            state.gattServer -> "RECEIVER_GATT_SERVER_ON"
            else -> null
        }
    }

    fun ready(role: EncounterRole, state: EncounterNativeTransportState): Boolean = when (role) {
        EncounterRole.INITIATOR -> state.hceSession && state.bleAdvertise && state.gattServer && violation(role, state) == null
        EncounterRole.RECEIVER -> state.readerMode && violation(role, state) == null
    }
}
