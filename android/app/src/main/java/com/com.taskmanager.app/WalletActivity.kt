package com.taskmanager.app

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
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

  private class PendingSave(val bytes: ByteArray)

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
          contentResolver.openOutputStream(uri)?.use { it.write(save.bytes) }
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
        statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT))
    super.onCreate(savedInstanceState)

    val root =
        LinearLayout(this).apply {
          orientation = LinearLayout.VERTICAL
          setBackgroundColor(BACKGROUND)
        }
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
        webView, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
    val tabBar = buildTabBar()
    root.addView(
        tabBar,
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    setContentView(root)

    // The app draws edge-to-edge; keep the page clear of the status bar, lift it above the
    // keyboard (hiding the app tabs meanwhile) and let the tab bar extend under the nav bar.
    ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
      val imeVisible = insets.isVisible(WindowInsetsCompat.Type.ime())
      view.setPadding(bars.left, bars.top, bars.right, if (imeVisible) ime.bottom else 0)
      tabBar.visibility = if (imeVisible) View.GONE else View.VISIBLE
      tabBar.setPadding(0, 0, 0, bars.bottom)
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

  private fun startUrl(intent: Intent?): String {
    if (!wantsAddExpense(intent)) return "$ORIGIN/"
    // A task's title arrives as the expense note ("Log an expense" from the task menu).
    val note = intent?.getStringExtra(EXTRA_NOTE)?.takeIf { it.isNotBlank() }
    return if (note == null) "$ORIGIN/expenses/new"
    else "$ORIGIN/expenses/new?note=${Uri.encode(note.take(200))}"
  }

  /** The launcher shortcut may deliver the extra as a boolean or a string. */
  @Suppress("DEPRECATION")
  private fun wantsAddExpense(intent: Intent?): Boolean {
    val value = intent?.extras?.get(EXTRA_ADD_EXPENSE)
    return value == true || value == "true"
  }

  /** Same Do-It / Wallet / Scribe switcher as the in-app tab bar (Wallet is the active tab). */
  private fun buildTabBar(): LinearLayout {
    val ctx = this
    val dp = resources.displayMetrics.density
    val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }

    fun addTab(emoji: String, label: String, active: Boolean, onClick: () -> Unit) {
      val item =
          LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            contentDescription = label
            isClickable = true
            setOnClickListener { onClick() }
          }
      item.addView(
          TextView(ctx).apply {
            text = emoji
            textSize = 19f
            alpha = if (active) 1f else 0.6f
            gravity = Gravity.CENTER
          })
      item.addView(
          TextView(ctx).apply {
            text = label
            textSize = 11f
            setTypeface(null, Typeface.BOLD)
            setTextColor(if (active) TAB_ACTIVE else TAB_MUTED)
            gravity = Gravity.CENTER
          })
      row.addView(item, LinearLayout.LayoutParams(0, (56 * dp).toInt(), 1f))
    }

    addTab("✅", "Tasks", false) { openMain("doit://today") }
    addTab("💰", "Wallet", true) {}
    addTab("✍️", "Scribe", false) { openMain("doit://journal") }

    return LinearLayout(ctx).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(TAB_BACKGROUND)
      addView(
          View(ctx).apply { setBackgroundColor(TAB_BORDER) },
          LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1))
      addView(
          row,
          LinearLayout.LayoutParams(
              LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    }
  }

  /** Switches to Do-It or Scribe via the app's deep links, then closes the wallet. */
  private fun openMain(uri: String) {
    startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse(uri), this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
    finish()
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
      requestSave(filename, contents.toByteArray(), mimeType)
    }

    /** Binary files (PDF reports, images) arrive base64-encoded. */
    @JavascriptInterface
    fun saveFileBase64(filename: String, base64: String, mimeType: String) {
      val bytes =
          try {
            android.util.Base64.decode(base64, android.util.Base64.DEFAULT)
          } catch (e: IllegalArgumentException) {
            return
          }
      requestSave(filename, bytes, mimeType)
    }

    /** Opens links such as upi:// payment requests in whatever app handles them. */
    @JavascriptInterface
    fun openExternal(url: String) {
      mainHandler.post {
        try {
          startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (e: ActivityNotFoundException) {
          Toast.makeText(this@WalletActivity, "No app can open this link", Toast.LENGTH_LONG).show()
        }
      }
    }

    private fun requestSave(filename: String, bytes: ByteArray, mimeType: String) {
      mainHandler.post {
        pendingSave = PendingSave(bytes)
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
    const val EXTRA_NOTE = "note"
    // Reserved by Android for app-local content; never resolves on the network.
    private const val HOST = "appassets.androidplatform.net"
    private const val ORIGIN = "https://$HOST"
    private const val ASSET_DIR = "wallet"
    private val BACKGROUND = Color.parseColor("#F6F4EF")
    private val TAB_BACKGROUND = Color.parseColor("#FFFFFF")
    private val TAB_BORDER = Color.parseColor("#E8E4DA")
    private val TAB_ACTIVE = Color.parseColor("#1F2933")
    private val TAB_MUTED = Color.parseColor("#7B8794")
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
