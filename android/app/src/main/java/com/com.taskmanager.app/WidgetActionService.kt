package com.taskmanager.app

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** Runs the JS "WidgetDone" task so a task ticked on the widget is completed even if the app is closed. */
class WidgetActionService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig =
      HeadlessJsTaskConfig("WidgetDone", Arguments.createMap(), 20_000, true)
}
