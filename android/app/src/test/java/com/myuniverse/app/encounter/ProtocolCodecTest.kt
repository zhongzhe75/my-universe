package com.myuniverse.app.encounter

import com.myuniverse.app.encounter.ble.BleFrameAccumulator
import com.myuniverse.app.encounter.ble.BleFrameCodec
import com.myuniverse.app.encounter.ble.UniverseBleConstants
import com.myuniverse.app.encounter.nfc.ApduCodec
import com.myuniverse.app.encounter.protocol.ENCOUNTER_SERVICE_UUID
import com.myuniverse.app.encounter.protocol.EncounterCapabilityRules
import com.myuniverse.app.encounter.protocol.EncounterSessionPolicy
import com.myuniverse.app.encounter.protocol.EncounterTransportGate
import com.myuniverse.app.encounter.protocol.EncounterProtocolCodec
import com.myuniverse.app.encounter.protocol.NativeTime
import com.myuniverse.app.encounter.protocol.MessageSequenceGuard
import java.util.UUID
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.json.JSONObject

class ProtocolCodecTest {
    @Test fun firstPublicPreviewRadioIdentifiersRemainStableForProtocolV1() {
        assertEquals("F04D59554E4956", ApduCodec.AID)
        assertEquals("6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5101", ENCOUNTER_SERVICE_UUID)
        assertEquals("6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5102", UniverseBleConstants.RX_UUID.toString())
        assertEquals("6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5103", UniverseBleConstants.TX_UUID.toString())
    }

    @Test fun apduSelectAndChunkedBootstrapRoundTrip() {
        assertTrue(ApduCodec.isSelect(ApduCodec.selectCommand()))
        val payload = ByteArray(913) { (it % 251).toByte() }
        val first = ApduCodec.decodeChunk(ApduCodec.encodeChunk(payload, 0))
        val chunks = (0 until first.total).map { ApduCodec.decodeChunk(ApduCodec.encodeChunk(payload, it)) }
        assertArrayEquals(payload, ApduCodec.reassemble(chunks))
        assertTrue(first.total > 1)
    }

    @Test fun selectAidIsValidatedByteForByteIncludingHeaderLengthAidAndLe() {
        val expected = byteArrayOf(0x00, 0xA4.toByte(), 0x04, 0x00, 0x07) + ApduCodec.hex("F04D59554E4956") + byteArrayOf(0x00)
        assertArrayEquals(expected, ApduCodec.selectCommand())
        assertEquals("F04D59554E4956", ApduCodec.readerAid())
        assertTrue(ApduCodec.isSelect(expected))
        assertFalse(ApduCodec.isSelect(expected.clone().also { it[5] = 0x01 }))
        assertFalse(ApduCodec.isSelect(expected.clone().also { it[4] = 0x06 }))
        assertFalse(ApduCodec.isSelect(expected.clone().also { it[it.lastIndex] = 0x01 }))
    }

    @Test fun wrongAidGetsARejectedStatusAndCannotDecodeAsBootstrap() {
        val error = assertThrows(com.myuniverse.app.encounter.nfc.ApduProtocolException::class.java) {
            ApduCodec.decodeChunk(ApduCodec.STATUS_AID_NOT_FOUND)
        }
        assertEquals("SELECT_AID_REJECTED", error.code)
    }

    @Test fun bootstrapIntegrityAndExpiryAreStrictlyValidated() {
        val value = JSONObject().apply {
            put("protocolVersion", 1); put("sessionId", "session"); put("mode", "new_relationship")
            put("initiatorUniverseId", "remote-universe"); put("initiatorNonce", "nonce")
            put("initiatorEphemeralPublicKey", "public-key")
            put("initiatorHint", JSONObject().put("universeFingerprint", "AAAA-BBBB").put("displayName", "Alice"))
            put("bleServiceId", ENCOUNTER_SERVICE_UUID); put("bleSessionToken", "token")
            put("expiresAt", NativeTime.format(20_000L))
        }
        value.put("integrity", EncounterProtocolCodec.bootstrapIntegrity(value))
        assertEquals("remote-universe", EncounterProtocolCodec.decodeBootstrap(EncounterProtocolCodec.encodeBootstrap(value), 10_000L).getString("initiatorUniverseId"))
        val changed = JSONObject(value.toString()).put("initiatorUniverseId", "tampered")
        assertThrows(IllegalArgumentException::class.java) { EncounterProtocolCodec.decodeBootstrap(EncounterProtocolCodec.encodeBootstrap(changed), 10_000L) }
        assertThrows(IllegalArgumentException::class.java) { EncounterProtocolCodec.decodeBootstrap(EncounterProtocolCodec.encodeBootstrap(value), 20_000L) }
    }

    @Test fun apduReadCommandCarriesChunkIndex() { assertEquals(513, ApduCodec.readIndex(ApduCodec.readCommand(513))) }

    @Test fun bleFramesReassembleAndVerifyHash() {
        val payload = ByteArray(1_200) { (it % 199).toByte() }
        val frames = BleFrameCodec.encode(UUID.randomUUID(), payload, 150)
        assertTrue(frames.size > 5)
        assertArrayEquals(payload, BleFrameCodec.reassemble(frames.reversed()))
    }

    @Test fun bleFramesRemainValidAtTheMinimumAttPayload() {
        val payload = ByteArray(320) { (it % 113).toByte() }
        val frames = BleFrameCodec.encode(UUID.randomUUID(), payload, 20)
        assertTrue(frames.all { it.size <= 20 })
        assertArrayEquals(payload, BleFrameCodec.reassemble(frames))
    }

    @Test fun bleAccumulatorWaitsForEveryChunk() {
        val payload = ByteArray(420) { it.toByte() }; val frames = BleFrameCodec.encode(UUID.randomUUID(), payload, 140)
        val accumulator = BleFrameAccumulator()
        frames.dropLast(1).forEach { assertNull(accumulator.accept(it)) }
        assertArrayEquals(payload, accumulator.accept(frames.last()))
    }

    @Test fun changedBleFrameFailsIntegrity() {
        val frames = BleFrameCodec.encode(UUID.randomUUID(), ByteArray(300) { it.toByte() }, 130).toMutableList()
        frames[0] = frames[0].clone().also { it[it.lastIndex] = (it.last() + 1).toByte() }
        assertThrows(IllegalArgumentException::class.java) { BleFrameCodec.reassemble(frames) }
    }

    @Test fun messageSequenceRejectsReplayAndOutOfOrderDelivery() {
        val guard = MessageSequenceGuard(); guard.accept(1); guard.accept(2)
        assertThrows(IllegalArgumentException::class.java) { guard.accept(2) }
        assertThrows(IllegalArgumentException::class.java) { guard.accept(1) }
        assertThrows(IllegalArgumentException::class.java) { MessageSequenceGuard().apply { accept(2) } }
    }

    @Test fun sessionExpiresAtTheConfiguredBoundary() {
        val created = 1_000L; val expires = EncounterSessionPolicy.expiresAt(created)
        assertFalse(EncounterSessionPolicy.isExpired(expires, expires - 1))
        assertTrue(EncounterSessionPolicy.isExpired(expires, expires))
    }

    @Test fun permissionsAndAdvertisingAreRoleAwareAcrossAndroidVersions() {
        assertEquals("nearbyLegacy", EncounterCapabilityRules.runtimePermissionGroup(30, true))
        assertEquals("nearbyInitiatorModern", EncounterCapabilityRules.runtimePermissionGroup(31, true))
        assertEquals("nearbyReceiverModern", EncounterCapabilityRules.runtimePermissionGroup(31, false))
        assertTrue(EncounterCapabilityRules.encounterUsable(true, true, true, true, true, false, false))
        assertFalse(EncounterCapabilityRules.encounterUsable(true, true, true, true, true, true, false))
    }

    @Test fun bleScanIsForbiddenUntilBootstrapValidation() {
        assertFalse(EncounterTransportGate.mayStartBleScan(false))
        assertTrue(EncounterTransportGate.mayStartBleScan(true))
    }
}
