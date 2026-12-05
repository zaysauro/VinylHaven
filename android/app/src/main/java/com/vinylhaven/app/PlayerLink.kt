package com.vinylhaven.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import org.json.JSONObject

/** O que está tocando, enviado pelo site (js/app.js → sendNowPlaying). */
data class NowPlaying(
    val state: String,
    val id: String,
    val title: String,
    val artist: String,
    val positionMs: Long,
    val durationMs: Long,
    val rate: Float,
    val seekable: Boolean,
    val updatedAt: Long,
    val artwork: Bitmap?,
) {
    val isPlaying get() = state == "playing"
    val isNone get() = state == "none"

    companion object {
        private var artCache: Pair<String, Bitmap?>? = null

        fun parse(json: String): NowPlaying {
            val o = JSONObject(json)
            val id = o.optString("id")
            val art = o.optString("artwork")
            val bitmap = artCache?.takeIf { it.first == id }?.second ?: decode(art).also { artCache = id to it }
            return NowPlaying(
                state = o.optString("state", "none"),
                id = id,
                title = o.optString("title"),
                artist = o.optString("artist"),
                positionMs = (o.optDouble("position", 0.0) * 1000).toLong(),
                durationMs = (o.optDouble("duration", 0.0) * 1000).toLong(),
                rate = o.optDouble("rate", 1.0).toFloat(),
                seekable = o.optBoolean("seekable", false),
                updatedAt = android.os.SystemClock.elapsedRealtime(),
                artwork = bitmap,
            )
        }

        private fun decode(dataUrl: String): Bitmap? = runCatching {
            val comma = dataUrl.indexOf(',')
            if (!dataUrl.startsWith("data:image") || comma < 0) return null
            val bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        }.getOrNull()
    }
}

/**
 * Liga o serviço de reprodução (notificação, fone, tela de bloqueio) ao WebView da Activity.
 * Os comandos viram chamadas a window.vinylHavenMedia(...) no site.
 */
object PlayerLink {
    @Volatile var current: NowPlaying? = null
    @Volatile var commandHandler: ((action: String, value: Double) -> Unit)? = null

    fun command(action: String, value: Double = 0.0) {
        commandHandler?.invoke(action, value)
    }
}
