package com.taskmanager.app

import com.facebook.react.ReactActivity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "TaskManager"

  override fun onCreate(savedInstanceState: Bundle?) {
    setIntent(shareToLink(intent))
    super.onCreate(savedInstanceState)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(shareToLink(intent))
  }

  /**
   * "Share → Nitya" arrives as ACTION_SEND with text. Rewrite it into a doit://share link so the
   * JS side handles it like every other deep link, whether the app was running or not.
   */
  private fun shareToLink(intent: Intent?): Intent {
    if (intent == null) return Intent()
    if (intent.action == Intent.ACTION_SEND && intent.type?.startsWith("text/") == true) {
      val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.take(4000)
      if (!text.isNullOrBlank()) {
        intent.action = Intent.ACTION_VIEW
        intent.data = Uri.parse("doit://share?text=" + Uri.encode(text))
      }
    }
    return intent
  }

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
