package com.myuniverse.app.encounter

import com.myuniverse.app.encounter.crypto.EncounterCrypto
import java.nio.charset.StandardCharsets
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class EncounterCryptoTest {
    @Test fun endpointsDeriveTheSameKey() {
        val a = EncounterCrypto.generateEphemeralKeyPair(); val b = EncounterCrypto.generateEphemeralKeyPair()
        val keyA = EncounterCrypto.deriveSessionKey(a, EncounterCrypto.encodePublicKey(b), "session", "a", "b", 1)
        val keyB = EncounterCrypto.deriveSessionKey(b, EncounterCrypto.encodePublicKey(a), "session", "a", "b", 1)
        assertArrayEquals(keyA, keyB)
    }

    @Test fun nonceChangesTheDerivedKey() {
        val a = EncounterCrypto.generateEphemeralKeyPair(); val b = EncounterCrypto.generateEphemeralKeyPair()
        val one = EncounterCrypto.deriveSessionKey(a, EncounterCrypto.encodePublicKey(b), "session", "a", "b", 1)
        val two = EncounterCrypto.deriveSessionKey(a, EncounterCrypto.encodePublicKey(b), "session", "a", "changed", 1)
        assertFalse(one.contentEquals(two))
    }

    @Test fun aesGcmRejectsTampering() {
        val key = ByteArray(32) { it.toByte() }; val aad = "session|PROFILE|1".toByteArray(StandardCharsets.UTF_8)
        val encrypted = EncounterCrypto.encrypt(key, "profile".toByteArray(), aad)
        val changed = encrypted.ciphertext.dropLast(2) + "AA"
        assertThrows(Exception::class.java) { EncounterCrypto.decrypt(key, encrypted.iv, changed, aad) }
    }

    @Test fun everyEncryptionUsesANewIv() {
        val key = ByteArray(32) { it.toByte() }; val aad = byteArrayOf(1)
        val first = EncounterCrypto.encrypt(key, byteArrayOf(2), aad)
        val second = EncounterCrypto.encrypt(key, byteArrayOf(2), aad)
        assertNotEquals(first.iv, second.iv)
    }

    @Test fun relationshipProofBindsIdAndChallenge() {
        val secret = EncounterCrypto.randomToken(32)
        val first = EncounterCrypto.relationshipProof(secret, "relationship", "challenge")
        assertTrue(first == EncounterCrypto.relationshipProof(secret, "relationship", "challenge"))
        assertNotEquals(first, EncounterCrypto.relationshipProof(secret, "relationship", "other"))
    }
}
