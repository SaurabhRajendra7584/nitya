package com.taskmanager.app

import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Speech to text for voice quick-add, using the phone's own recogniser. */
class SpeechModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  private var recognizer: SpeechRecognizer? = null

  override fun getName() = "Speech"

  @ReactMethod
  fun isAvailable(promise: Promise) {
    promise.resolve(SpeechRecognizer.isRecognitionAvailable(reactContext))
  }

  /** Resolves the spoken text, or null if nothing was heard. Needs RECORD_AUDIO granted first. */
  @ReactMethod
  fun listen(languageTag: String?, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null || !SpeechRecognizer.isRecognitionAvailable(reactContext)) {
      promise.reject("NO_SPEECH", "Speech recognition is not available on this phone")
      return
    }
    activity.runOnUiThread {
      recognizer?.destroy()
      val r = SpeechRecognizer.createSpeechRecognizer(reactContext)
      recognizer = r
      var settled = false
      fun finish(text: String?, error: String? = null) {
        if (settled) return
        settled = true
        r.destroy()
        if (recognizer === r) recognizer = null
        if (error != null) promise.reject("SPEECH_ERROR", error) else promise.resolve(text)
      }
      r.setRecognitionListener(
          object : RecognitionListener {
            override fun onResults(results: Bundle?) {
              val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              finish(list?.firstOrNull())
            }

            override fun onError(code: Int) {
              when (code) {
                SpeechRecognizer.ERROR_NO_MATCH,
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> finish(null)
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                    finish(null, "Microphone permission is needed")
                else -> finish(null, "Could not hear that (code $code)")
              }
            }

            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onPartialResults(partialResults: Bundle?) {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
          })
      val intent =
          Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
              .putExtra(
                  RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
              .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
      if (!languageTag.isNullOrBlank()) {
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag)
      }
      r.startListening(intent)
    }
  }

  @ReactMethod
  fun stop() {
    reactContext.currentActivity?.runOnUiThread { recognizer?.stopListening() }
  }
}
