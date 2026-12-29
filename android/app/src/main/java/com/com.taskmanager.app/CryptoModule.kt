package com.taskmanager.app

import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Passphrase encryption for backups: PBKDF2-HMAC-SHA256 (210,000 rounds) -> AES-256-GCM.
 * Output is base64 of: salt(16) | iv(12) | ciphertext+tag.
 */
class CryptoModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "BackupCrypto"

  private fun key(passphrase: String, salt: ByteArray): SecretKeySpec {
    val spec = PBEKeySpec(passphrase.toCharArray(), salt, 210_000, 256)
    val raw = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
    return SecretKeySpec(raw, "AES")
  }

  @ReactMethod
  fun encrypt(passphrase: String, plain: String, promise: Promise) {
    Thread {
          try {
            val rng = SecureRandom()
            val salt = ByteArray(16).also { rng.nextBytes(it) }
            val iv = ByteArray(12).also { rng.nextBytes(it) }
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, key(passphrase, salt), GCMParameterSpec(128, iv))
            val body = cipher.doFinal(plain.toByteArray(StandardCharsets.UTF_8))
            promise.resolve(Base64.encodeToString(salt + iv + body, Base64.NO_WRAP))
          } catch (e: Exception) {
            promise.reject("CRYPTO_ERROR", e.message, e)
          }
        }
        .start()
  }

  /** Rejects with WRONG_PASSPHRASE when the passphrase or file is wrong (GCM tag mismatch). */
  @ReactMethod
  fun decrypt(passphrase: String, encoded: String, promise: Promise) {
    Thread {
          try {
            val all = Base64.decode(encoded, Base64.DEFAULT)
            if (all.size < 16 + 12 + 16) {
              promise.reject("BAD_FILE", "This is not a Nitya backup")
              return@Thread
            }
            val salt = all.copyOfRange(0, 16)
            val iv = all.copyOfRange(16, 28)
            val body = all.copyOfRange(28, all.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(passphrase, salt), GCMParameterSpec(128, iv))
            promise.resolve(String(cipher.doFinal(body), StandardCharsets.UTF_8))
          } catch (e: javax.crypto.AEADBadTagException) {
            promise.reject("WRONG_PASSPHRASE", "Wrong passphrase, or the file is damaged")
          } catch (e: Exception) {
            promise.reject("CRYPTO_ERROR", e.message, e)
          }
        }
        .start()
  }
}
