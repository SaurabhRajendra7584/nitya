package com.taskmanager.app

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class TaskWidgetPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
      listOf(
          TaskWidgetModule(reactContext),
          WalletModule(reactContext),
          ScribeFilesModule(reactContext),
          CalendarSyncModule(reactContext),
          AppLockModule(reactContext),
          SpeechModule(reactContext),
          CryptoModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
      emptyList()
}
