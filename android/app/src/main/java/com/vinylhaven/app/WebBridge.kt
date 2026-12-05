package com.vinylhaven.app

import android.util.Base64
import android.webkit.JavascriptInterface
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.ConcurrentHashMap

/**
 * Recebe do JavaScript (js/native.js) um arquivo em pedaços base64 e grava
 * num arquivo temporário. Quando termina, avisa a Activity para abrir "Salvar em…".
 */
class WebBridge(
    private val cacheDir: File,
    private val onFileReady: (file: File, name: String, mime: String) -> Unit,
    private val onNowPlaying: (json: String) -> Unit,
) {
    private class Pending(val file: File, val name: String, val mime: String)

    private val pending = ConcurrentHashMap<String, Pending>()

    @JavascriptInterface
    fun begin(id: String, name: String, mime: String) {
        val dir = File(cacheDir, "exports").apply { mkdirs() }
        val safeId = id.filter { it.isLetterOrDigit() }.take(40).ifEmpty { "file" }
        val file = File(dir, safeId)
        file.delete()
        file.createNewFile()
        pending[id] = Pending(file, sanitize(name), mime.ifBlank { "application/octet-stream" })
    }

    @JavascriptInterface
    fun append(id: String, base64: String) {
        val p = pending[id] ?: return
        FileOutputStream(p.file, true).use { it.write(Base64.decode(base64, Base64.DEFAULT)) }
    }

    @JavascriptInterface
    fun finish(id: String) {
        val p = pending.remove(id) ?: return
        onFileReady(p.file, p.name, p.mime)
    }

    /** Estado do player (título, capa, posição…) para a notificação de mídia. */
    @JavascriptInterface
    fun nowPlaying(json: String) {
        onNowPlaying(json)
    }

    private fun sanitize(name: String): String {
        val clean = name.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim().take(120)
        return clean.ifEmpty { "arquivo" }
    }
}
