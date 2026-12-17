package com.taskmanager.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.WebView
import android.webkit.WebViewClient
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException

/** File access for Scribe: save/open documents, print a note to PDF, and render imported PDFs as page images. */
class ScribeFilesModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  private var savePromise: Promise? = null
  private var saveBytes: ByteArray? = null
  private var pickPromise: Promise? = null

  private val listener =
      object : ActivityEventListener {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?
        ) {
          when (requestCode) {
            REQUEST_SAVE -> finishSave(resultCode, data)
            REQUEST_PICK -> finishPick(resultCode, data)
          }
        }

        override fun onNewIntent(intent: Intent) {}
      }

  init {
    reactContext.addActivityEventListener(listener)
  }

  override fun getName() = "ScribeFiles"

  /** Asks the user where to save [base64] content; resolves true once written. */
  @ReactMethod
  fun saveFile(filename: String, mimeType: String, base64: String, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No foreground activity")
      return
    }
    savePromise?.resolve(false)
    savePromise = promise
    try {
      saveBytes = Base64.decode(base64, Base64.DEFAULT)
      val intent =
          Intent(Intent.ACTION_CREATE_DOCUMENT)
              .addCategory(Intent.CATEGORY_OPENABLE)
              .setType(mimeType.ifBlank { "application/octet-stream" })
              .putExtra(Intent.EXTRA_TITLE, filename)
      activity.startActivityForResult(intent, REQUEST_SAVE)
    } catch (e: Exception) {
      savePromise = null
      saveBytes = null
      promise.reject("SAVE_FAILED", e)
    }
  }

  private fun finishSave(resultCode: Int, data: Intent?) {
    val promise = savePromise
    val bytes = saveBytes
    savePromise = null
    saveBytes = null
    val uri = data?.data
    if (promise == null) return
    if (resultCode != Activity.RESULT_OK || uri == null || bytes == null) {
      promise.resolve(false)
      return
    }
    try {
      reactContext.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
      promise.resolve(true)
    } catch (e: IOException) {
      promise.reject("SAVE_FAILED", e)
    }
  }

  /**
   * Lets the user choose a document. Resolves {name, mime, path, base64?}: small files come back as
   * base64, PDFs only as a cache path (use [renderPdf]). Resolves null when cancelled.
   */
  @ReactMethod
  fun pickFile(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No foreground activity")
      return
    }
    pickPromise?.resolve(null)
    pickPromise = promise
    try {
      val intent =
          Intent(Intent.ACTION_OPEN_DOCUMENT)
              .addCategory(Intent.CATEGORY_OPENABLE)
              .setType("*/*")
              .putExtra(
                  Intent.EXTRA_MIME_TYPES,
                  arrayOf(
                      "text/plain",
                      "text/markdown",
                      "text/*",
                      "application/pdf",
                      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                      "application/octet-stream"))
      activity.startActivityForResult(intent, REQUEST_PICK)
    } catch (e: ActivityNotFoundException) {
      pickPromise = null
      promise.reject("PICK_FAILED", e)
    }
  }

  private fun finishPick(resultCode: Int, data: Intent?) {
    val promise = pickPromise ?: return
    pickPromise = null
    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null) {
      promise.resolve(null)
      return
    }
    try {
      val name = displayName(uri)
      val mime = reactContext.contentResolver.getType(uri) ?: ""
      val isPdf = mime == "application/pdf" || name.lowercase().endsWith(".pdf")
      val result = Arguments.createMap()
      result.putString("name", name)
      result.putString("mime", mime)
      if (isPdf) {
        val copy = File(reactContext.cacheDir, "scribe-import.pdf")
        reactContext.contentResolver.openInputStream(uri)?.use { input ->
          copy.outputStream().use { input.copyTo(it) }
        }
        result.putString("path", copy.absolutePath)
      } else {
        val out = ByteArrayOutputStream()
        reactContext.contentResolver.openInputStream(uri)?.use { input ->
          val buffer = ByteArray(16 * 1024)
          while (true) {
            val n = input.read(buffer)
            if (n < 0) break
            out.write(buffer, 0, n)
            if (out.size() > MAX_IMPORT_BYTES) {
              promise.reject("TOO_LARGE", "File is larger than 25 MB")
              return
            }
          }
        }
        result.putString("base64", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP))
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("PICK_FAILED", e)
    }
  }

  private fun displayName(uri: Uri): String {
    reactContext.contentResolver
        .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
        ?.use { cursor ->
          if (cursor.moveToFirst()) {
            return cursor.getString(0) ?: "document"
          }
        }
    return uri.lastPathSegment ?: "document"
  }

  /** Renders up to [maxPages] pages of a PDF (from [pickFile]) as JPEG data URIs. */
  @ReactMethod
  fun renderPdf(path: String, maxPages: Int, promise: Promise) {
    Thread {
          try {
            val pages = Arguments.createArray()
            ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
              PdfRenderer(fd).use { renderer ->
                val count = minOf(renderer.pageCount, maxPages)
                for (i in 0 until count) {
                  renderer.openPage(i).use { page ->
                    val width = PDF_PAGE_WIDTH_PX
                    val height = (width.toFloat() * page.height / page.width).toInt()
                    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                    bitmap.eraseColor(Color.WHITE)
                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    val out = ByteArrayOutputStream()
                    bitmap.compress(Bitmap.CompressFormat.JPEG, 80, out)
                    bitmap.recycle()
                    pages.pushString(
                        "data:image/jpeg;base64," +
                            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP))
                  }
                }
                val result = Arguments.createMap()
                result.putArray("pages", pages)
                result.putInt("total", renderer.pageCount)
                promise.resolve(result)
              }
            }
          } catch (e: Exception) {
            promise.reject("PDF_FAILED", e)
          }
        }
        .start()
  }

  /** Opens Android's print sheet for [html]; the user picks "Save as PDF". */
  @ReactMethod
  fun printHtml(title: String, html: String, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No foreground activity")
      return
    }
    activity.runOnUiThread {
      try {
        val webView = WebView(activity)
        webView.settings.javaScriptEnabled = false
        webView.webViewClient =
            object : WebViewClient() {
              override fun onPageFinished(view: WebView, url: String?) {
                val printManager = activity.getSystemService(PrintManager::class.java)
                printManager.print(
                    title,
                    view.createPrintDocumentAdapter(title),
                    PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
                promise.resolve(true)
              }
            }
        webView.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
      } catch (e: Exception) {
        promise.reject("PRINT_FAILED", e)
      }
    }
  }

  companion object {
    private const val REQUEST_SAVE = 7101
    private const val REQUEST_PICK = 7102
    private const val MAX_IMPORT_BYTES = 25 * 1024 * 1024
    private const val PDF_PAGE_WIDTH_PX = 1000
  }
}
