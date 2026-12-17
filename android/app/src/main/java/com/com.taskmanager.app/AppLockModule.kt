package com.taskmanager.app

import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Fingerprint / face unlock for Nitya's app lock. The PIN itself is checked in JS. */
class AppLockModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "AppLock"

  @ReactMethod
  fun canUseBiometrics(promise: Promise) {
    val result = BiometricManager.from(reactContext).canAuthenticate(BIOMETRIC_WEAK)
    promise.resolve(result == BiometricManager.BIOMETRIC_SUCCESS)
  }

  /** Resolves true when the user unlocks, false if they cancel or choose "Use PIN". */
  @ReactMethod
  fun authenticate(title: String, promise: Promise) {
    val activity = reactContext.currentActivity as? FragmentActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }
    activity.runOnUiThread {
      var settled = false
      fun settle(ok: Boolean) {
        if (!settled) {
          settled = true
          promise.resolve(ok)
        }
      }
      try {
        val prompt =
            BiometricPrompt(
                activity,
                ContextCompat.getMainExecutor(activity),
                object : BiometricPrompt.AuthenticationCallback() {
                  override fun onAuthenticationSucceeded(
                      result: BiometricPrompt.AuthenticationResult
                  ) = settle(true)

                  override fun onAuthenticationError(code: Int, message: CharSequence) =
                      settle(false)
                })
        val info =
            BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setNegativeButtonText("Use PIN")
                .setAllowedAuthenticators(BIOMETRIC_WEAK)
                .build()
        prompt.authenticate(info)
      } catch (e: Exception) {
        settle(false)
      }
    }
  }
}
