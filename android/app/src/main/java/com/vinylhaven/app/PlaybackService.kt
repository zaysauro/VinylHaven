package com.vinylhaven.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder

/**
 * Mantém a música tocando com o app em segundo plano e mostra os controles
 * na notificação, na tela de bloqueio, no fone Bluetooth e no relógio.
 * Quem toca de fato é o WebView; este serviço só espelha o estado e repassa comandos.
 */
class PlaybackService : Service() {

    private lateinit var session: MediaSession
    private lateinit var notifications: NotificationManager
    private var inForeground = false

    override fun onCreate() {
        super.onCreate()
        instance = this
        notifications = getSystemService(NotificationManager::class.java)
        notifications.createNotificationChannel(
            NotificationChannel(CHANNEL, getString(R.string.channel_playback), NotificationManager.IMPORTANCE_LOW).apply {
                description = getString(R.string.channel_playback_desc)
                setShowBadge(false)
            },
        )
        session = MediaSession(this, "VinylHaven").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() = PlayerLink.command("play")
                override fun onPause() = PlayerLink.command("pause")
                override fun onStop() = PlayerLink.command("stop")
                override fun onSeekTo(pos: Long) = PlayerLink.command("seek", pos / 1000.0)
                override fun onRewind() = PlayerLink.command("skip", -10.0)
                override fun onFastForward() = PlayerLink.command("skip", 10.0)
                override fun onSkipToPrevious() = PlayerLink.command("seek", 0.0)
            })
            setSessionActivity(openAppIntent())
            isActive = true
        }
        // Precisa entrar em primeiro plano logo após ser iniciado
        goForeground(buildNotification(PlayerLink.current))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_TOGGLE -> PlayerLink.command("toggle")
            ACTION_BACK -> PlayerLink.command("skip", -10.0)
            ACTION_FORWARD -> PlayerLink.command("skip", 10.0)
            ACTION_CLOSE -> {
                PlayerLink.command("pause")
                stopEverything()
                return START_NOT_STICKY
            }
            else -> update(PlayerLink.current)
        }
        return START_NOT_STICKY
    }

    fun update(np: NowPlaying?) {
        if (np == null || np.isNone) {
            stopEverything()
            return
        }
        session.setMetadata(
            MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, np.title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, np.artist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, "Vinyl Haven")
                .putLong(MediaMetadata.METADATA_KEY_DURATION, if (np.durationMs > 0) np.durationMs else -1)
                .apply { np.artwork?.let { putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it) } }
                .build(),
        )
        var actions = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
            PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_STOP
        if (np.seekable) {
            actions = actions or PlaybackState.ACTION_SEEK_TO or PlaybackState.ACTION_REWIND or
                PlaybackState.ACTION_FAST_FORWARD or PlaybackState.ACTION_SKIP_TO_PREVIOUS
        }
        session.setPlaybackState(
            PlaybackState.Builder()
                .setActions(actions)
                .setState(
                    if (np.isPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                    np.positionMs,
                    if (np.isPlaying) np.rate else 0f,
                    np.updatedAt,
                )
                .build(),
        )

        val notification = buildNotification(np)
        if (np.isPlaying) {
            goForeground(notification)
        } else {
            // Pausado: sai do primeiro plano, mas deixa a notificação (que pode ser dispensada)
            if (inForeground) {
                stopForeground(STOP_FOREGROUND_DETACH)
                inForeground = false
            }
            notifications.notify(NOTIFICATION_ID, notification)
        }
    }

    private fun goForeground(notification: Notification) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
            inForeground = true
        } catch (e: Exception) {
            // Android 12+ pode recusar vindo do segundo plano: ao menos mantém a notificação
            notifications.notify(NOTIFICATION_ID, notification)
        }
    }

    private fun buildNotification(np: NowPlaying?): Notification {
        val playing = np?.isPlaying == true
        val seekable = np?.seekable == true
        val builder = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(np?.title ?: getString(R.string.app_name))
            .setContentText(np?.artist ?: "")
            .setSubText(getString(R.string.app_name))
            .setLargeIcon(np?.artwork)
            .setContentIntent(openAppIntent())
            .setDeleteIntent(serviceIntent(ACTION_CLOSE))
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setOngoing(playing)
            .setColor(0xFFD97706.toInt())

        val compact = mutableListOf<Int>()
        if (seekable) {
            builder.addAction(action(R.drawable.ic_replay, R.string.action_back10, ACTION_BACK))
            compact += 0
        }
        builder.addAction(
            if (playing) action(R.drawable.ic_pause, R.string.action_pause, ACTION_TOGGLE)
            else action(R.drawable.ic_play, R.string.action_play, ACTION_TOGGLE),
        )
        compact += compact.size
        if (seekable) {
            builder.addAction(action(R.drawable.ic_forward, R.string.action_fwd10, ACTION_FORWARD))
            compact += compact.size
        }
        builder.addAction(action(R.drawable.ic_close, R.string.action_close, ACTION_CLOSE))

        builder.setStyle(
            Notification.MediaStyle()
                .setMediaSession(session.sessionToken)
                .setShowActionsInCompactView(*compact.toIntArray()),
        )
        return builder.build()
    }

    private fun action(icon: Int, title: Int, act: String) =
        Notification.Action.Builder(Icon.createWithResource(this, icon), getString(title), serviceIntent(act)).build()

    private fun serviceIntent(act: String): PendingIntent =
        PendingIntent.getService(
            this,
            act.hashCode(),
            Intent(this, PlaybackService::class.java).setAction(act),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    private fun openAppIntent(): PendingIntent =
        PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    private fun stopEverything() {
        stopForeground(STOP_FOREGROUND_REMOVE)
        inForeground = false
        notifications.cancel(NOTIFICATION_ID)
        stopSelf()
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // App fechado pelo usuário: o WebView (e a música) vão junto
        stopEverything()
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        session.isActive = false
        session.release()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val CHANNEL = "playback"
        private const val NOTIFICATION_ID = 33
        private const val ACTION_TOGGLE = "com.vinylhaven.app.TOGGLE"
        private const val ACTION_BACK = "com.vinylhaven.app.BACK"
        private const val ACTION_FORWARD = "com.vinylhaven.app.FORWARD"
        private const val ACTION_CLOSE = "com.vinylhaven.app.CLOSE"

        @Volatile private var instance: PlaybackService? = null

        /** Chamado (na thread principal) sempre que o site muda o estado de reprodução. */
        fun onNowPlaying(context: Context, np: NowPlaying) {
            PlayerLink.current = np
            val running = instance
            when {
                running != null -> running.update(np)
                np.isPlaying -> runCatching {
                    context.startForegroundService(Intent(context, PlaybackService::class.java))
                }
            }
        }

        fun stop(context: Context) {
            val running = instance
            if (running != null) running.stopEverything()
            else context.stopService(Intent(context, PlaybackService::class.java))
        }
    }
}
