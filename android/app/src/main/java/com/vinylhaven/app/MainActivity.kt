package com.vinylhaven.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import android.provider.OpenableColumns
import android.graphics.Color
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.webkit.JsResult
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.util.UUID

class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingExport: File? = null
    private var pageReady = false
    private val pendingOpen = mutableListOf<String>()
    private var askedNotifications = false

    /** Arquivos recebidos de outros apps, servidos ao site em /shared/<token>. */
    private class SharedFile(val uri: Uri, val name: String, val mime: String)
    private val sharedFiles = mutableMapOf<String, SharedFile>()

    /** O site é servido por https://appassets.androidplatform.net (origem segura: IndexedDB persistente). */
    private val assetLoader by lazy {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/shared/") { token ->
                val shared = synchronized(sharedFiles) { sharedFiles[token] } ?: return@addPathHandler null
                runCatching {
                    WebResourceResponse(shared.mime, null, contentResolver.openInputStream(shared.uri))
                }.getOrNull()
            }
            .build()
    }

    private val pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = fileCallback ?: return@registerForActivityResult
        fileCallback = null
        callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data))
    }

    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    private val saveDocument = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val file = pendingExport ?: return@registerForActivityResult
        pendingExport = null
        val uri = result.data?.data
        if (result.resultCode == RESULT_OK && uri != null) {
            val ok = runCatching {
                contentResolver.openOutputStream(uri)?.use { out -> file.inputStream().use { it.copyTo(out) } }
                    ?: error("sem destino")
            }.isSuccess
            Toast.makeText(this, if (ok) R.string.saved else R.string.save_failed, Toast.LENGTH_SHORT).show()
        }
        file.delete()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        volumeControlStream = AudioManager.STREAM_MUSIC

        val debuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        WebView.setWebContentsDebuggingEnabled(debuggable)

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#160D07"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = true
                loadWithOverviewMode = true
                useWideViewPort = true
            }
            webViewClient = AppWebViewClient()
            webChromeClient = AppChromeClient()
            addJavascriptInterface(
                WebBridge(
                    cacheDir,
                    onFileReady = { file, name, mime -> runOnUiThread { askWhereToSave(file, name, mime) } },
                    onNowPlaying = { json ->
                        val np = runCatching { NowPlaying.parse(json) }.getOrNull()
                        if (np != null) runOnUiThread { onNowPlaying(np) }
                    },
                ),
                "VinylHavenAndroid",
            )
            // Mantém a página (e o áudio) com prioridade mesmo com o app em segundo plano
            setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        }

        PlayerLink.commandHandler = { action, value ->
            runOnUiThread {
                webView.evaluateJavascript(
                    "window.vinylHavenMedia && window.vinylHavenMedia(${JSONObject.quote(action)}, $value)",
                    null,
                )
            }
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#160D07"))
            addView(webView, FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        }
        setContentView(root)

        // Respeita barra de status, recorte da câmera e teclado
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime(),
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("(window.vinylHavenBack && window.vinylHavenBack()) ? 1 : 0") { handled ->
                    // Nada aberto: manda o app para o fundo em vez de fechar, para a música continuar
                    if (handled != "1") moveTaskToBack(true)
                }
            }
        })

        if (savedInstanceState != null) webView.restoreState(savedInstanceState)
        if (webView.url == null) webView.loadUrl(START_URL)
        if (savedInstanceState == null) handleIncoming(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncoming(intent)
    }

    private fun onNowPlaying(np: NowPlaying) {
        PlaybackService.onNowPlaying(this, np)
        // Android 13+: pede uma vez para mostrar a notificação com os controles
        if (np.isPlaying && !askedNotifications && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            askedNotifications = true
            askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    /** "Abrir com Vinyl Haven" / "Compartilhar": entrega o arquivo ao site. */
    private fun handleIncoming(intent: Intent?) {
        intent ?: return
        val uri: Uri = when (intent.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> if (Build.VERSION.SDK_INT >= 33) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            else -> null
        } ?: return
        intent.action = null // não reabrir ao girar a tela

        val name = runCatching {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/') ?: "arquivo"
        val mime = contentResolver.getType(uri) ?: intent.type ?: "application/octet-stream"
        val token = UUID.randomUUID().toString()
        synchronized(sharedFiles) { sharedFiles[token] = SharedFile(uri, name, mime) }

        val js = "window.vinylHavenOpenFile && window.vinylHavenOpenFile(" +
            "${JSONObject.quote("https://$APP_HOST/shared/$token")}, ${JSONObject.quote(name)}, ${JSONObject.quote(mime)})"
        if (pageReady) webView.evaluateJavascript(js, null) else pendingOpen += js
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        PlayerLink.commandHandler = null
        if (isFinishing) PlaybackService.stop(this)
        webView.destroy()
        super.onDestroy()
    }

    private fun askWhereToSave(file: File, name: String, mime: String) {
        pendingExport?.delete()
        pendingExport = file
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = mime
            putExtra(Intent.EXTRA_TITLE, name)
        }
        try {
            saveDocument.launch(intent)
        } catch (e: ActivityNotFoundException) {
            pendingExport = null
            file.delete()
            Toast.makeText(this, R.string.save_failed, Toast.LENGTH_SHORT).show()
        }
    }

    private inner class AppWebViewClient : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
            assetLoader.shouldInterceptRequest(request.url)

        override fun onPageFinished(view: WebView, url: String) {
            pageReady = true
            pendingOpen.forEach { view.evaluateJavascript(it, null) }
            pendingOpen.clear()
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            if (url.host == APP_HOST) return false
            // Links externos abrem no navegador
            runCatching { startActivity(Intent(Intent.ACTION_VIEW, url)) }
            return true
        }
    }

    private inner class AppChromeClient : WebChromeClient() {
        override fun onShowFileChooser(
            view: WebView,
            callback: ValueCallback<Array<Uri>>,
            params: FileChooserParams,
        ): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = callback

            val mimes = params.acceptTypes
                .flatMap { it.split(",") }
                .map { it.trim() }
                .filter { it.contains("/") }
                .distinct()
            val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = if (mimes.size == 1) mimes[0] else "*/*"
                if (mimes.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, mimes.toTypedArray())
                if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            }
            return try {
                pickFiles.launch(intent)
                true
            } catch (e: ActivityNotFoundException) {
                fileCallback = null
                Toast.makeText(this@MainActivity, R.string.no_app, Toast.LENGTH_SHORT).show()
                false
            }
        }

        override fun onJsAlert(view: WebView, url: String, message: String, result: JsResult): Boolean {
            AlertDialog.Builder(this@MainActivity)
                .setMessage(message)
                .setPositiveButton(R.string.ok) { _, _ -> result.confirm() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }

        override fun onJsConfirm(view: WebView, url: String, message: String, result: JsResult): Boolean {
            AlertDialog.Builder(this@MainActivity)
                .setMessage(message)
                .setPositiveButton(R.string.ok) { _, _ -> result.confirm() }
                .setNegativeButton(R.string.cancel) { _, _ -> result.cancel() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }
    }

    companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val START_URL = "https://$APP_HOST/assets/www/index.html"
    }
}
