package com.taskmanager.app

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Lets JS hand the widget a JSON snapshot of tasks and ask it to redraw. */
class TaskWidgetModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "TaskWidget"

  @ReactMethod
  fun update(json: String, promise: Promise) {
    try {
      reactContext
          .getSharedPreferences(TaskWidgetProvider.PREFS, android.content.Context.MODE_PRIVATE)
          .edit()
          .putString(TaskWidgetProvider.KEY_DATA, json)
          .apply()
      TaskWidgetProvider.refreshAll(reactContext)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("WIDGET_ERROR", e)
    }
  }
}
