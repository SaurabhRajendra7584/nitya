package com.taskmanager.app

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/** Quick Settings tile that opens the "new task" screen. */
class QuickAddTileService : TileService() {

  override fun onStartListening() {
    qsTile?.apply {
      state = Tile.STATE_INACTIVE
      label = "Add task"
      updateTile()
    }
  }

  override fun onClick() {
    val intent =
        Intent(Intent.ACTION_VIEW, Uri.parse("doit://add"), this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    if (Build.VERSION.SDK_INT >= 34) {
      val pending =
          PendingIntent.getActivity(
              this, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      startActivityAndCollapse(pending)
    } else {
      @Suppress("DEPRECATION") startActivityAndCollapse(intent)
    }
  }
}
