package com.myuniverse.app.encounter

import com.myuniverse.app.encounter.protocol.EncounterNativeTransportState
import com.myuniverse.app.encounter.protocol.EncounterRole
import com.myuniverse.app.encounter.protocol.EncounterRoleRouting
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EncounterRoleRoutingTest {
    @Test fun startInitiatorRoutesOnlyToHceAdvertiserAndGattServer() {
        val plan = EncounterRoleRouting.startPlan(EncounterRole.INITIATOR)
        assertEquals(0, plan.readerModeEnableCount)
        assertEquals(1, plan.hceStartCount)
        assertEquals(1, plan.bleAdvertiseCount)
        assertEquals(1, plan.gattServerCount)
    }

    @Test fun startReceiverRoutesOnlyToReaderMode() {
        val plan = EncounterRoleRouting.startPlan(EncounterRole.RECEIVER)
        assertEquals(1, plan.readerModeEnableCount)
        assertEquals(0, plan.hceStartCount)
        assertEquals(0, plan.bleAdvertiseCount)
        assertEquals(0, plan.gattServerCount)
    }

    @Test fun initiatorReadinessRequiresAllThreeNativeReadinessCallbacks() {
        val ready = EncounterNativeTransportState(hceSession = true, bleAdvertise = true, gattServer = true)
        assertTrue(EncounterRoleRouting.ready(EncounterRole.INITIATOR, ready))
        assertFalse(EncounterRoleRouting.ready(EncounterRole.INITIATOR, ready.copy(bleAdvertise = false)))
        assertNull(EncounterRoleRouting.violation(EncounterRole.INITIATOR, ready))
    }

    @Test fun mixedRolesAreRejectedInBothDirections() {
        assertEquals(
            "INITIATOR_READER_MODE_ON",
            EncounterRoleRouting.violation(EncounterRole.INITIATOR, EncounterNativeTransportState(readerMode = true)),
        )
        assertEquals(
            "RECEIVER_HCE_SESSION_ON",
            EncounterRoleRouting.violation(EncounterRole.RECEIVER, EncounterNativeTransportState(hceSession = true)),
        )
    }
}
