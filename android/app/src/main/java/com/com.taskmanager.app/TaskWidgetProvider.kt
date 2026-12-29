package com.taskmanager.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.view.View
import android.widget.RemoteViews
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

/**
 * Nitya home-screen widget. Tap a row to open it, "+" to quick-add.
 * - Narrow (about 2 cells wide): compact list of everything due today.
 * - Wider: the next task in large type, with more upcoming rows as you make it taller.
 */
class TaskWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { manager.updateAppWidget(it, build(context, manager.getAppWidgetOptions(it))) }
  }

  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == ACTION_DONE) {
      val id = intent.getIntExtra(EXTRA_TASK_ID, -1)
      if (id >= 0) markDone(context, id)
      return
    }
    super.onReceive(context, intent)
  }

  override fun onAppWidgetOptionsChanged(
      context: Context,
      manager: AppWidgetManager,
      appWidgetId: Int,
      newOptions: Bundle
  ) {
    manager.updateAppWidget(appWidgetId, build(context, newOptions))
  }

  companion object {
    private class Snapshot(val items: JSONArray, val subtitle: String, val hasData: Boolean)

    const val PREFS = "task_widget"
    const val KEY_DATA = "data"
    const val KEY_PENDING_DONE = "pending_done"
    const val ACTION_DONE = "com.taskmanager.app.WIDGET_DONE"
    const val EXTRA_TASK_ID = "taskId"

    // Below this width (dp) the widget is 2 cells wide and switches to the compact list.
    private const val COMPACT_MAX_WIDTH_DP = 180
    private const val COMPACT_MAX_LINES = 6

    // row container, title, due text, priority bar, done button
    private val ROW_IDS =
        arrayOf(
            intArrayOf(R.id.row0, R.id.title0, R.id.due0, R.id.bar0, R.id.done0),
            intArrayOf(R.id.row1, R.id.title1, R.id.due1, R.id.bar1, R.id.done1),
            intArrayOf(R.id.row2, R.id.title2, R.id.due2, R.id.bar2, R.id.done2),
            intArrayOf(R.id.row3, R.id.title3, R.id.due3, R.id.bar3, R.id.done3),
            intArrayOf(R.id.row4, R.id.title4, R.id.due4, R.id.bar4, R.id.done4),
        )

    private val COMPACT_LINE_IDS =
        intArrayOf(
            R.id.c_line0, R.id.c_line1, R.id.c_line2, R.id.c_line3, R.id.c_line4, R.id.c_line5)

    private fun donePending(context: Context, id: Int): PendingIntent {
      val intent =
          Intent(context, TaskWidgetProvider::class.java)
              .setAction(ACTION_DONE)
              .putExtra(EXTRA_TASK_ID, id)
      return PendingIntent.getBroadcast(
          context,
          1000 + id,
          intent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    /**
     * The tap on a widget check. The widget redraws immediately from its own snapshot and
     * remembers the id; JS then completes the task for real (recurrence, reminders, calendar).
     */
    private fun markDone(context: Context, id: Int) {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val pending = prefs.getString(KEY_PENDING_DONE, "") ?: ""
      val ids = pending.split(",").filter { it.isNotBlank() }.toMutableList()
      if (!ids.contains(id.toString())) ids.add(id.toString())
      val edit = prefs.edit().putString(KEY_PENDING_DONE, ids.joinToString(","))

      val raw = prefs.getString(KEY_DATA, null)
      if (raw != null) {
        try {
          val json = JSONObject(raw)
          val old = json.getJSONArray("items")
          val kept = JSONArray()
          for (i in 0 until old.length()) {
            val item = old.getJSONObject(i)
            if (item.optInt("id") != id) kept.put(item)
          }
          if (kept.length() < old.length()) {
            json.put("items", kept)
            json.put("dueCount", maxOf(0, json.optInt("dueCount", 0) - 1))
            json.put("doneToday", json.optInt("doneToday", 0) + 1)
            edit.putString(KEY_DATA, json.toString())
          }
        } catch (_: Exception) {}
      }
      edit.apply()
      refreshAll(context)

      // Let JS finish the job right away, even if the app is closed. If Android refuses to
      // start the service, the id stays queued and is applied the next time the app opens.
      try {
        context.startService(Intent(context, WidgetActionService::class.java))
      } catch (_: Exception) {}
    }

    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, TaskWidgetProvider::class.java))
      ids.forEach { manager.updateAppWidget(it, build(context, manager.getAppWidgetOptions(it))) }
    }

    private fun openApp(context: Context, uri: String, code: Int): PendingIntent {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri), context, MainActivity::class.java)
      intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
      return PendingIntent.getActivity(
          context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun priorityColor(p: String): Int =
        when (p) {
          "high" -> Color.parseColor("#E5484D")
          "medium" -> Color.parseColor("#F2A65A")
          else -> Color.parseColor("#8FA3B5")
        }

    // Recomputed on every redraw so "Today 6 PM" / "Overdue" never go stale between app opens.
    private fun dueLabel(dueAt: Long, now: Long): String {
      val time = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(dueAt))
      val dayDiff = Math.floorDiv(dueAt - startOfDay(now), 86_400_000L)
      return when {
        dueAt < now -> if (dayDiff < 0) "Overdue" else "Overdue · $time"
        dayDiff == 0L -> "Today $time"
        dayDiff == 1L -> "Tomorrow $time"
        else -> "${SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(dueAt))} $time"
      }
    }

    private fun startOfDay(now: Long): Long =
        Calendar.getInstance()
            .apply {
              timeInMillis = now
              set(Calendar.HOUR_OF_DAY, 0)
              set(Calendar.MINUTE, 0)
              set(Calendar.SECOND, 0)
              set(Calendar.MILLISECOND, 0)
            }
            .timeInMillis

    private fun loadSnapshot(context: Context): Snapshot {
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_DATA, null)
      if (raw != null) {
        try {
          val json = JSONObject(raw)
          return Snapshot(
              json.getJSONArray("items"),
              "${json.optInt("dueCount", 0)} to do · ${json.optInt("doneToday", 0)} done today",
              true)
        } catch (_: Exception) {}
      }
      return Snapshot(JSONArray(), "Tap + to add a task", false)
    }

    private fun isCompact(options: Bundle?): Boolean {
      val widthDp = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0
      return widthDp in 1 until COMPACT_MAX_WIDTH_DP
    }

    private fun heightDp(options: Bundle?): Int =
        options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)?.takeIf { it > 0 } ?: 200

    fun build(context: Context, options: Bundle? = null): RemoteViews {
      val snapshot = loadSnapshot(context)
      val now = System.currentTimeMillis()
      val height = heightDp(options)
      return if (isCompact(options)) buildCompact(context, snapshot, now, height)
      else buildFull(context, snapshot, now, height)
    }

    private fun buildCompact(
        context: Context,
        snapshot: Snapshot,
        now: Long,
        height: Int
    ): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.widget_tasks_compact)
      views.setOnClickPendingIntent(R.id.c_root, openApp(context, "doit://today", 1))
      views.setOnClickPendingIntent(R.id.c_add, openApp(context, "doit://add", 2))

      // Everything due today (including overdue) plus pinned tasks, soonest first.
      val endOfToday = startOfDay(now) + 86_400_000L
      val today = ArrayList<JSONObject>()
      for (i in 0 until snapshot.items.length()) {
        val item = snapshot.items.getJSONObject(i)
        val dueAt = item.optLong("dueAt", 0L)
        if (dueAt == 0L || dueAt < endOfToday) today.add(item)
      }

      views.setTextViewText(
          R.id.c_title, if (today.isEmpty()) "Today" else "Today · ${today.size}")

      // Fit the lines to the height: roughly 18dp per line after the header.
      val maxLines = ((height - 56) / 18).coerceIn(2, COMPACT_MAX_LINES)
      val overflow = today.size > maxLines
      val shown = if (overflow) maxLines - 1 else today.size
      COMPACT_LINE_IDS.forEachIndexed { i, lineId ->
        when {
          i < shown -> {
            val item = today[i]
            val dueAt = item.optLong("dueAt", 0L)
            val overdue = if (dueAt > 0L) dueAt < now else item.optBoolean("overdue")
            // ▲ marks overdue; the colour of the leading mark is the priority.
            val text = SpannableString("${if (overdue) "▲" else "●"} ${item.optString("title")}")
            text.setSpan(
                ForegroundColorSpan(priorityColor(item.optString("priority"))),
                0,
                1,
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            views.setViewVisibility(lineId, View.VISIBLE)
            views.setTextViewText(lineId, text)
            views.setOnClickPendingIntent(
                lineId, openApp(context, "doit://task/${item.optInt("id")}", 20 + i))
          }
          overflow && i == maxLines - 1 -> {
            val more = SpannableString("+${today.size - shown} more")
            more.setSpan(
                ForegroundColorSpan(Color.parseColor("#7B8794")),
                0,
                more.length,
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            views.setViewVisibility(lineId, View.VISIBLE)
            views.setTextViewText(lineId, more)
            views.setOnClickPendingIntent(lineId, openApp(context, "doit://today", 1))
          }
          else -> views.setViewVisibility(lineId, View.GONE)
        }
      }

      views.setTextViewText(
          R.id.c_empty, if (snapshot.hasData) "All clear for today" else "Tap + to add a task")
      views.setViewVisibility(R.id.c_empty, if (today.isEmpty()) View.VISIBLE else View.GONE)
      return views
    }

    private fun buildFull(context: Context, snapshot: Snapshot, now: Long, height: Int): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.widget_tasks)
      views.setOnClickPendingIntent(R.id.widget_root, openApp(context, "doit://today", 1))
      views.setOnClickPendingIntent(R.id.widget_add, openApp(context, "doit://add", 2))
      val date = SimpleDateFormat("EEE d MMM", Locale.getDefault()).format(Date(now)).uppercase()
      views.setTextViewText(R.id.widget_subtitle, "$date · ${snapshot.subtitle.uppercase()}")

      val items = ArrayList<JSONObject>()
      for (i in 0 until snapshot.items.length()) items.add(snapshot.items.getJSONObject(i))
      // The hero is the first task that is not already late; late ones follow as rows.
      val hero =
          items.firstOrNull {
            val d = it.optLong("dueAt", 0L)
            d == 0L || d >= now
          } ?: items.firstOrNull()
      val rest = items.filter { it !== hero }

      val tall = height >= 170
      val rowBudget = if (tall) ((height - 190) / 46).coerceIn(0, ROW_IDS.size) else 0
      views.setInt(R.id.widget_hero, "setMaxLines", if (height < 170) 2 else 3)

      if (hero == null) {
        views.setViewVisibility(R.id.widget_kicker, View.GONE)
        views.setViewVisibility(R.id.widget_hero_row, View.GONE)
        views.setViewVisibility(R.id.widget_hero_meta, View.GONE)
      } else {
        views.setViewVisibility(R.id.widget_hero_row, View.VISIBLE)
        val dueAt = hero.optLong("dueAt", 0L)
        val time = if (dueAt > 0L) dueLabel(dueAt, now) else hero.optString("due")
        views.setViewVisibility(R.id.widget_kicker, View.VISIBLE)
        views.setTextViewText(R.id.widget_kicker, "UP NEXT · ${time.uppercase()}")
        views.setTextViewText(R.id.widget_hero, hero.optString("title"))
        views.setViewVisibility(R.id.widget_hero_meta, if (tall) View.VISIBLE else View.GONE)
        views.setTextViewText(
            R.id.widget_hero_meta,
            hero.optString("priority").replaceFirstChar { it.uppercase() } + " priority")
        views.setOnClickPendingIntent(
            R.id.widget_hero, openApp(context, "doit://task/${hero.optInt("id")}", 9))
        views.setOnClickPendingIntent(R.id.widget_hero_done, donePending(context, hero.optInt("id")))
      }

      ROW_IDS.forEachIndexed { i, ids ->
        if (i < rowBudget && i < rest.size) {
          val item = rest[i]
          views.setViewVisibility(ids[0], View.VISIBLE)
          views.setTextViewText(ids[1], item.optString("title"))
          val dueAt = item.optLong("dueAt", 0L)
          val overdue = if (dueAt > 0L) dueAt < now else item.optBoolean("overdue")
          views.setTextViewText(
              ids[2], if (dueAt > 0L) dueLabel(dueAt, now) else item.optString("due"))
          views.setTextColor(
              ids[2], if (overdue) Color.parseColor("#D64545") else Color.parseColor("#7B8794"))
          views.setInt(ids[3], "setBackgroundColor", priorityColor(item.optString("priority")))
          views.setOnClickPendingIntent(
              ids[0], openApp(context, "doit://task/${item.optInt("id")}", 10 + i))
          views.setOnClickPendingIntent(ids[4], donePending(context, item.optInt("id")))
        } else {
          views.setViewVisibility(ids[0], View.GONE)
        }
      }
      views.setTextViewText(
          R.id.widget_empty, if (snapshot.hasData) "All clear." else "Tap + to add a task")
      views.setViewVisibility(R.id.widget_empty, if (hero == null) View.VISIBLE else View.GONE)
      return views
    }
  }
}
