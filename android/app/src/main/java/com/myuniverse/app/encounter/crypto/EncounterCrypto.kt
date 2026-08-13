package com.myuniverse.app.encounter.crypto

import java.nio.charset.StandardCharsets
import java.security.KeyFactory
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.spec.ECGenParameterSpec
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import javax.crypto.KeyAgreement
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi

data class EncryptedPayload(val iv: String, val ciphertext: String)

@OptIn(ExperimentalEncodingApi::class)
object EncounterCrypto {
    private val random = SecureRandom()

    fun generateEphemeralKeyPair(): KeyPair = KeyPairGenerator.getInstance("EC").run {
        initialize(ECGenParameterSpec("secp256r1"), random)
        generateKeyPair()
    }

    fun encodePublicKey(pair: KeyPair): String = Base64.Default.encode(pair.public.encoded)

    fun randomToken(bytes: Int): String {
        val value = ByteArray(bytes)
        random.nextBytes(value)
        return Base64.Default.encode(value)
    }

    fun deriveSessionKey(
        localKeys: KeyPair,
        remotePublicKey: String,
        sessionId: String,
        initiatorNonce: String,
        receiverNonce: String,
        protocolVersion: Int,
    ): ByteArray {
        val remote = KeyFactory.getInstance("EC").generatePublic(
            X509EncodedKeySpec(Base64.Default.decode(remotePublicKey)),
        )
        val agreement = KeyAgreement.getInstance("ECDH")
        agreement.init(localKeys.private)
        agreement.doPhase(remote, true)
        val shared = agreement.generateSecret()
        val salt = "$sessionId|$initiatorNonce|$receiverNonce|$protocolVersion".toByteArray(StandardCharsets.UTF_8)
        return hkdfSha256(shared, salt, "my-universe/encounter/session-key".toByteArray(StandardCharsets.UTF_8), 32)
    }

    fun encrypt(key: ByteArray, plaintext: ByteArray, additionalData: ByteArray): EncryptedPayload {
        val iv = ByteArray(12)
        random.nextBytes(iv)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, iv))
        cipher.updateAAD(additionalData)
        val result = cipher.doFinal(plaintext)
        return EncryptedPayload(
            Base64.Default.encode(iv),
            Base64.Default.encode(result),
        )
    }

    fun decrypt(key: ByteArray, iv: String, ciphertext: String, additionalData: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, Base64.Default.decode(iv)))
        cipher.updateAAD(additionalData)
        return cipher.doFinal(Base64.Default.decode(ciphertext))
    }

    fun relationshipProof(secretBase64: String, relationshipId: String, challenge: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(Base64.Default.decode(secretBase64), "HmacSHA256"))
        return Base64.Default.encode(mac.doFinal("$relationshipId|$challenge".toByteArray(StandardCharsets.UTF_8)))
    }

    fun sha256(bytes: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(bytes)

    private fun hkdfSha256(input: ByteArray, salt: ByteArray, info: ByteArray, length: Int): ByteArray {
        val extract = Mac.getInstance("HmacSHA256")
        extract.init(SecretKeySpec(salt, "HmacSHA256"))
        val pseudoRandomKey = extract.doFinal(input)
        val output = ByteArray(length)
        var previous = ByteArray(0)
        var offset = 0
        var counter = 1
        while (offset < length) {
            val expand = Mac.getInstance("HmacSHA256")
            expand.init(SecretKeySpec(pseudoRandomKey, "HmacSHA256"))
            expand.update(previous)
            expand.update(info)
            expand.update(counter.toByte())
            previous = expand.doFinal()
            val take = minOf(previous.size, length - offset)
            System.arraycopy(previous, 0, output, offset, take)
            offset += take
            counter++
        }
        pseudoRandomKey.fill(0)
        return output
    }
}
