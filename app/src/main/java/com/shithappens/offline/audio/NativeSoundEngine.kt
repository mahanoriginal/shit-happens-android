package com.shithappens.offline.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.SoundPool
import android.os.Build
import android.os.SystemClock
import java.util.concurrent.ConcurrentHashMap
import kotlin.random.Random

/**
 * Low-latency native Android SoundPool engine for bundled tactile tabletop foley & party stings.
 * Handles spam-tap throttling, pitch micro-variation, audio focus, and lifecycle pause/release.
 */
class NativeSoundEngine(context: Context) {

    private val appContext = context.applicationContext
    private val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

    private val soundPool: SoundPool
    private val soundIds = ConcurrentHashMap<String, Int>()
    private val loadedIds = ConcurrentHashMap.newKeySet<Int>()
    private val lastPlayedAt = ConcurrentHashMap<String, Long>()

    @Volatile
    var isMuted: Boolean = false

    @Volatile
    private var isPaused: Boolean = false

    @Volatile
    private var isReleased: Boolean = false

    private var focusRequest: AudioFocusRequest? = null

    private val assetManifest = mapOf(
        "ui_click" to "www/audio/ui_click.wav",
        "card_select" to "www/audio/card_select.wav",
        "card_deal" to "www/audio/card_deal.wav",
        "card_slam" to "www/audio/card_slam.wav",
        "hand_dump" to "www/audio/hand_dump.wav",
        "reveal_flip" to "www/audio/reveal_flip.wav",
        "vote_stamp" to "www/audio/vote_stamp.wav",
        "round_win" to "www/audio/round_win.wav",
        "fail_sting" to "www/audio/fail_sting.wav",
        "timer_tick" to "www/audio/timer_tick.wav",
        "emote_pop" to "www/audio/emote_pop.wav",
        "victory_fanfare" to "www/audio/victory_fanfare.wav"
    )

    private val minCooldownMs = mapOf(
        "ui_click" to 45L,
        "card_select" to 55L,
        "card_deal" to 65L,
        "emote_pop" to 90L,
        "timer_tick" to 450L
    )

    init {
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        soundPool = SoundPool.Builder()
            .setMaxStreams(10)
            .setAudioAttributes(attrs)
            .build()

        soundPool.setOnLoadCompleteListener { _, sampleId, status ->
            if (status == 0) {
                loadedIds.add(sampleId)
            }
        }

        preloadAssets()
    }

    private fun preloadAssets() {
        assetManifest.forEach { (key, path) ->
            try {
                appContext.assets.openFd(path).use { afd ->
                    val id = soundPool.load(afd, 1)
                    if (id > 0) soundIds[key] = id
                }
            } catch (_: Exception) {
                // Missing or unreadable asset handled gracefully without crashing.
            }
        }
    }

    fun play(name: String, volume: Float = 1.0f, rateJitter: Boolean = false): Boolean {
        if (isMuted || isPaused || isReleased) return false
        val id = soundIds[name] ?: return false
        if (!loadedIds.contains(id)) return false

        val now = SystemClock.elapsedRealtime()
        val cooldown = minCooldownMs[name] ?: 70L
        val prev = lastPlayedAt[name] ?: 0L
        if (now - prev < cooldown) return true
        lastPlayedAt[name] = now

        val clampedVol = volume.coerceIn(0f, 1f)
        val rate = if (rateJitter) 0.96f + Random.nextFloat() * 0.08f else 1.0f
        return try {
            soundPool.play(id, clampedVol, clampedVol, 1, 0, rate) != 0
        } catch (_: Exception) {
            false
        }
    }

    fun requestTransientFocus() {
        val am = audioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_GAME)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    .setAcceptsDelayedFocusGain(false)
                    .build()
                focusRequest = req
                am.requestAudioFocus(req)
            }
        } catch (_: Exception) {}
    }

    fun abandonFocus() {
        val am = audioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                focusRequest?.let { am.abandonAudioFocusRequest(it) }
                focusRequest = null
            }
        } catch (_: Exception) {}
    }

    fun onPause() {
        if (isReleased) return
        isPaused = true
        try {
            soundPool.autoPause()
            abandonFocus()
        } catch (_: Exception) {}
    }

    fun onResume() {
        if (isReleased) return
        isPaused = false
        try {
            soundPool.autoResume()
        } catch (_: Exception) {}
    }

    fun release() {
        if (isReleased) return
        isReleased = true
        try {
            abandonFocus()
            soundPool.release()
        } catch (_: Exception) {}
        soundIds.clear()
        loadedIds.clear()
    }
}
