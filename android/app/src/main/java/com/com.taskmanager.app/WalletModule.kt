package com.taskmanager.app

import android.content.Intent
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Lets the task screens open the Wallet (expense tracker) screen. */
class WalletModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "Wallet"

  @ReactMethod
  fun open(addExpense: Boolean, promise: Promise) {
    launch(Intent(reactContext, WalletActivity::class.java)
        .putExtra(WalletActivity.EXTRA_ADD_EXPENSE, addExpense), promise)
  }

  /** Opens "add expense" with the note pre-filled, e.g. the title of the task it was for. */
  @ReactMethod
  fun addExpenseWithNote(note: String, promise: Promise) {
    launch(Intent(reactContext, WalletActivity::class.java)
        .putExtra(WalletActivity.EXTRA_ADD_EXPENSE, true)
        .putExtra(WalletActivity.EXTRA_NOTE, note), promise)
  }

  private fun launch(intent: Intent, promise: Promise) {
    try {
      val from = reactContext.currentActivity
      if (from != null) {
        from.startActivity(intent)
        from.overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out)
      } else {
        reactContext.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("WALLET_ERROR", e)
    }
  }
}
