package com.taskmanager.app

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.FileNotFoundException
import java.io.IOException

/**
 * Hosts the Wallet (expense tracker) inside Do-It.
 *
 * The wallet is a web app (see /wallet in the repo) whose production build is
 * shipped in this APK under assets/wallet. It's served from a fixed https
 * origin — intercepted here, never hitting the network — so IndexedDB, Web
 * Crypto (PIN lock), ES modules and the pdf.js worker all behave exactly as
 * they do in a browser, and the data persists between launches.
 */
class WalletActivity : AppCompatActivity() {

  private lateinit var webView: WebView
  private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
  private var pendingSave: PendingSave? = null

  private class PendingSave(val contents: String)

  private val fileChooserLauncher =
      registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = fileChooserCallback
        fileChooserCallback = null
        callback?.onReceiveValue(
            WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data))
      }

  private val saveFileLauncher =
      registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val save = pendingSave
        pendingSave = null
        val uri = result.data?.data
        if (save == null || result.resultCode != RESULT_OK || uri == null) {
          return@registerForActivityResult
        }
        try {
          contentResolver.openOutputStream(uri)?.use { it.write(save.contents.toByteArray()) }
          Toast.makeText(this, "Saved", Toast.LENGTH_SHORT).show()
        } catch (e: IOException) {
          Toast.makeText(this, "Couldn't save the file", Toast.LENGTH_LONG).show()
        }
      }

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    // Same on every Android version: draw under transparent bars (light icons
    // on the dark wallet background) and pad the page via insets below.
    enableEdgeToEdge(
        statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT))
    super.onCreate(savedInstanceState)

    val root = FrameLayout(this).apply { setBackgroundColor(BACKGROUND) }
    webView =
        WebView(this).apply {
          setBackgroundColor(BACKGROUND)
          settings.javaScriptEnabled = true
          settings.domStorageEnabled = true
          settings.databaseEnabled = true
          settings.allowFileAccess = false
          settings.allowContentAccess = true
          settings.mediaPlaybackRequiresUserGesture = true
          webViewClient = WalletClient()
          webChromeClient = WalletChromeClient()
          addJavascriptInterface(Bridge(), "DoItBridge")
        }
    root.addView(
        webView,
        FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
    setContentView(root)

    // The app draws edge-to-edge; keep the page clear of the status/nav bars
    // and lift it above the keyboard.
    ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
      val bars =
          insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      WindowInsetsCompat.CONSUMED
    }

    onBackPressedDispatcher.addCallback(
        this,
        object : OnBackPressedCallback(true) {
          override fun handleOnBackPressed() {
            if (webView.canGoBack()) webView.goBack() else openTasks()
          }
        })

    if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
      webView.loadUrl(startUrl(intent))
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    if (wantsAddExpense(intent)) {
      webView.loadUrl(startUrl(intent))
    }
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    webView.saveState(outState)
  }

  override fun onDestroy() {
    fileChooserCallback?.onReceiveValue(null)
    fileChooserCallback = null
    webView.destroy()
    super.onDestroy()
  }

  private fun startUrl(intent: Intent?): String =
      if (wantsAddExpense(intent)) "$ORIGIN/expenses/new" else "$ORIGIN/"

  /** The launcher shortcut may deliver the extra as a boolean or a string. */
  @Suppress("DEPRECATION")
  private fun wantsAddExpense(intent: Intent?): Boolean {
    val value = intent?.extras?.get(EXTRA_ADD_EXPENSE)
    return value == true || value == "true"
  }

  /** Back to the task list: reuse it if it's underneath, otherwise start it. */
  private fun openTasks() {
    if (isTaskRoot) {
      startActivity(
          Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP))
    }
    finish()
  }

  /** Exposed to the page as `window.DoItBridge`. Called on a binder thread. */
  inner class Bridge {
    @JavascriptInterface fun isEmbedded(): Boolean = true

    @JavascriptInterface
    fun openTasks() {
      mainHandler.post { this@WalletActivity.openTasks() }
    }

    /** Blob downloads don't work in a WebView; let the user pick where to save instead. */
    @JavascriptInterface
    fun saveFile(filename: String, contents: String, mimeType: String) {
      mainHandler.post {
        pendingSave = PendingSave(contents)
        val intent =
            Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mimeType.ifBlank { "application/octet-stream" })
                .putExtra(Intent.EXTRA_TITLE, filename)
        try {
          saveFileLauncher.launch(intent)
        } catch (e: ActivityNotFoundException) {
          pendingSave = null
          Toast.makeText(this@WalletActivity, "No app available to save files", Toast.LENGTH_LONG)
              .show()
        }
      }
    }
  }

  private inner class WalletClient : WebViewClient() {
    override fun shouldInterceptRequest(
        view: WebView,
        request: WebResourceRequest
    ): WebResourceResponse? {
      val url = request.url
      if (url.scheme != "https" || url.host != HOST) return null
      return serveAsset(url.path.orEmpty())
    }

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
      val url = request.url
      if (url.host == HOST) return false
      // Anything external (help links etc.) opens in the browser, not in here.
      try {
        startActivity(Intent(Intent.ACTION_VIEW, url))
      } catch (e: ActivityNotFoundException) {
        // No browser installed: nothing sensible to do.
      }
      return true
    }
  }

  private inner class WalletChromeClient : WebChromeClient() {
    override fun onShowFileChooser(
        webView: WebView,
        filePathCallback: ValueCallback<Array<Uri>>,
        params: FileChooserParams
    ): Boolean {
      fileChooserCallback?.onReceiveValue(null)
      fileChooserCallback = filePathCallback
      return try {
        fileChooserLauncher.launch(params.createIntent())
        true
      } catch (e: ActivityNotFoundException) {
        fileChooserCallback = null
        false
      }
    }
  }

  private fun serveAsset(rawPath: String): WebResourceResponse {
    val path = rawPath.trimStart('/').ifEmpty { "index.html" }
    val isFile = path.substringAfterLast('/').contains('.')
    // Client-side routes (/expenses, /budgets, ...) all resolve to the SPA shell.
    val assetPath = if (isFile) "$ASSET_DIR/$path" else "$ASSET_DIR/index.html"
    return try {
      WebResourceResponse(mimeType(assetPath), "utf-8", assets.open(assetPath)).apply {
        responseHeaders = mapOf("Cache-Control" to "no-cache")
      }
    } catch (e: FileNotFoundException) {
      WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), null)
    } catch (e: IOException) {
      WebResourceResponse("text/plain", "utf-8", 500, "Error", emptyMap(), null)
    }
  }

  companion object {
    const val EXTRA_ADD_EXPENSE = "addExpense"
    // Reserved by Android for app-local content; never resolves on the network.
    private const val HOST = "appassets.androidplatform.net"
    private const val ORIGIN = "https://$HOST"
    private const val ASSET_DIR = "wallet"
    private val BACKGROUND = Color.parseColor("#0B0F19")
    private val mainHandler = Handler(Looper.getMainLooper())

    private fun mimeType(path: String): String =
        when (path.substringAfterLast('.', "").lowercase()) {
          "html" -> "text/html"
          "js", "mjs" -> "text/javascript"
          "css" -> "text/css"
          "json", "map" -> "application/json"
          "webmanifest" -> "application/manifest+json"
          "svg" -> "image/svg+xml"
          "png" -> "image/png"
          "jpg", "jpeg" -> "image/jpeg"
          "webp" -> "image/webp"
          "ico" -> "image/x-icon"
          "woff2" -> "font/woff2"
          "woff" -> "font/woff"
          "ttf" -> "font/ttf"
          "wasm" -> "application/wasm"
          "bcmap" -> "application/octet-stream"
          else -> "application/octet-stream"
        }
  }
}
