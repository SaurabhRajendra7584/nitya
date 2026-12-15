package com.taskmanager.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

/** Home-screen widget: today's tasks at a glance, tap a row to open, "+" to quick-add. */
class TaskWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { manager.updateAppWidget(it, build(context)) }
  }

  companion object {
    const val PREFS = "task_widget"
    const val KEY_DATA = "data"

    // row container, title, due text, priority bar
    private val ROW_IDS =
        arrayOf(
            intArrayOf(R.id.row0, R.id.title0, R.id.due0, R.id.bar0),
            intArrayOf(R.id.row1, R.id.title1, R.id.due1, R.id.bar1),
            intArrayOf(R.id.row2, R.id.title2, R.id.due2, R.id.bar2),
            intArrayOf(R.id.row3, R.id.title3, R.id.due3, R.id.bar3),
            intArrayOf(R.id.row4, R.id.title4, R.id.due4, R.id.bar4),
        )

    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, TaskWidgetProvider::class.java))
      ids.forEach { manager.updateAppWidget(it, build(context)) }
    }

    private fun openApp(context: Context, uri: String, code: Int): PendingIntent {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri), context, MainActivity::class.java)
      intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
      return PendingIntent.getActivity(
          context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun priorityColor(p: String): Int =
        when (p) {
          "high" -> Color.parseColor("#F76E6E")
          "medium" -> Color.parseColor("#F7B84F")
          else -> Color.parseColor("#4FCB8B")
        }

    // Recomputed on every redraw so "Today 6 PM" / "Overdue" never go stale between app opens.
    private fun dueLabel(dueAt: Long, now: Long): String {
      val time = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(dueAt))
      val startOfToday =
          Calendar.getInstance()
              .apply {
                timeInMillis = now
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
              }
              .timeInMillis
      val dayMs = 86_400_000L
      val dayDiff = Math.floorDiv(dueAt - startOfToday, dayMs)
      return when {
        dueAt < now -> if (dayDiff < 0) "Overdue" else "Overdue · $time"
        dayDiff == 0L -> "Today $time"
        dayDiff == 1L -> "Tomorrow $time"
        else -> "${SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(dueAt))} $time"
      }
    }

    fun build(context: Context): RemoteViews {
      val now = System.currentTimeMillis()
      val views = RemoteViews(context.packageName, R.layout.widget_tasks)
      views.setOnClickPendingIntent(R.id.widget_root, openApp(context, "doit://today", 1))
      views.setOnClickPendingIntent(R.id.widget_add, openApp(context, "doit://add", 2))

      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_DATA, null)
      var items = JSONArray()
      var subtitle = "Tap + to add a task"
      if (raw != null) {
        try {
          val json = JSONObject(raw)
          items = json.getJSONArray("items")
          subtitle = "${json.optInt("dueCount", 0)} to do · ${json.optInt("doneToday", 0)} done today"
        } catch (_: Exception) {
          items = JSONArray()
        }
      }
      views.setTextViewText(R.id.widget_subtitle, subtitle)

      ROW_IDS.forEachIndexed { i, ids ->
        if (i < items.length()) {
          val item = items.getJSONObject(i)
          views.setViewVisibility(ids[0], View.VISIBLE)
          views.setTextViewText(ids[1], item.optString("title"))
          val dueAt = item.optLong("dueAt", 0L)
          val overdue = if (dueAt > 0L) dueAt < now else item.optBoolean("overdue")
          views.setTextViewText(
              ids[2], if (dueAt > 0L) dueLabel(dueAt, now) else item.optString("due"))
          views.setTextColor(
              ids[2], if (overdue) Color.parseColor("#F76E6E") else Color.parseColor("#9AA1AC"))
          views.setInt(ids[3], "setBackgroundColor", priorityColor(item.optString("priority")))
          views.setOnClickPendingIntent(
              ids[0], openApp(context, "doit://task/${item.optInt("id")}", 10 + i))
        } else {
          views.setViewVisibility(ids[0], View.GONE)
        }
      }
      views.setViewVisibility(R.id.widget_empty, if (items.length() == 0) View.VISIBLE else View.GONE)
      return views
    }
  }
}
