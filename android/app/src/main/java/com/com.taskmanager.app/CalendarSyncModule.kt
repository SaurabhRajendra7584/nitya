package com.taskmanager.app

import android.Manifest
import android.content.ContentUris
import android.content.ContentValues
import android.content.pm.PackageManager
import android.provider.CalendarContract
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.TimeZone

/** Mirrors Do-It tasks into any calendar on the phone through CalendarContract. */
class CalendarSyncModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "CalendarSync"

  private fun hasPermission(): Boolean =
      ContextCompat.checkSelfPermission(reactContext, Manifest.permission.READ_CALENDAR) ==
          PackageManager.PERMISSION_GRANTED &&
          ContextCompat.checkSelfPermission(reactContext, Manifest.permission.WRITE_CALENDAR) ==
              PackageManager.PERMISSION_GRANTED

  @ReactMethod
  fun getCalendars(promise: Promise) {
    if (!hasPermission()) {
      promise.reject("NO_PERMISSION", "Calendar permission not granted")
      return
    }
    try {
      val result = Arguments.createArray()
      val projection =
          arrayOf(
              CalendarContract.Calendars._ID,
              CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,
              CalendarContract.Calendars.ACCOUNT_NAME,
              CalendarContract.Calendars.CALENDAR_COLOR)
      val selection =
          "${CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL} >= ? AND " +
              "${CalendarContract.Calendars.VISIBLE} = 1"
      val args = arrayOf(CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR.toString())
      reactContext.contentResolver
          .query(
              CalendarContract.Calendars.CONTENT_URI,
              projection,
              selection,
              args,
              "${CalendarContract.Calendars.ACCOUNT_NAME} ASC")
          ?.use { cursor ->
            while (cursor.moveToNext()) {
              val item = Arguments.createMap()
              item.putString("id", cursor.getLong(0).toString())
              item.putString("name", cursor.getString(1) ?: "")
              item.putString("account", cursor.getString(2) ?: "")
              item.putInt("color", cursor.getInt(3))
              result.pushMap(item)
            }
          }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("CALENDAR_ERROR", e)
    }
  }

  @ReactMethod
  fun upsertEvent(
      calendarId: String,
      eventId: String?,
      title: String,
      description: String,
      startMs: Double,
      endMs: Double,
      reminderMinutes: Double,
      promise: Promise
  ) {
    if (!hasPermission()) {
      promise.reject("NO_PERMISSION", "Calendar permission not granted")
      return
    }
    try {
      val resolver = reactContext.contentResolver
      val values =
          ContentValues().apply {
            put(CalendarContract.Events.TITLE, title)
            put(CalendarContract.Events.DESCRIPTION, description)
            put(CalendarContract.Events.DTSTART, startMs.toLong())
            put(CalendarContract.Events.DTEND, endMs.toLong())
            put(CalendarContract.Events.EVENT_TIMEZONE, TimeZone.getDefault().id)
          }

      var id: Long? = null
      val existing = eventId?.toLongOrNull()
      if (existing != null) {
        val uri = ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, existing)
        // The calendar of an existing event can't be changed, so it isn't part of an update.
        if (resolver.update(uri, values, null, null) > 0) {
          id = existing
        }
      }
      if (id == null) {
        values.put(CalendarContract.Events.CALENDAR_ID, calendarId.toLong())
        val uri = resolver.insert(CalendarContract.Events.CONTENT_URI, values)
        id = uri?.lastPathSegment?.toLongOrNull()
      }
      if (id == null) {
        promise.reject("CALENDAR_ERROR", "Could not create the calendar event")
        return
      }

      resolver.delete(
          CalendarContract.Reminders.CONTENT_URI,
          "${CalendarContract.Reminders.EVENT_ID} = ?",
          arrayOf(id.toString()))
      if (reminderMinutes >= 0) {
        val reminder =
            ContentValues().apply {
              put(CalendarContract.Reminders.EVENT_ID, id)
              put(CalendarContract.Reminders.MINUTES, reminderMinutes.toInt())
              put(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT)
            }
        resolver.insert(CalendarContract.Reminders.CONTENT_URI, reminder)
      }
      promise.resolve(id.toString())
    } catch (e: Exception) {
      promise.reject("CALENDAR_ERROR", e)
    }
  }

  @ReactMethod
  fun deleteEvent(eventId: String, promise: Promise) {
    if (!hasPermission()) {
      promise.reject("NO_PERMISSION", "Calendar permission not granted")
      return
    }
    try {
      val id = eventId.toLongOrNull()
      if (id != null) {
        val uri = ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, id)
        reactContext.contentResolver.delete(uri, null, null)
      }
      // An event that is already gone is not an error.
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("CALENDAR_ERROR", e)
    }
  }
}
