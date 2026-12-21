package com.shithappens.offline

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface
import com.shithappens.offline.network.HotspotTransport
import com.shithappens.offline.network.RoomHub
import org.json.JSONObject

class NativeBridge(
    private val activity: MainActivity,
    private val hub: RoomHub
) {
    @JavascriptInterface
    fun getDeviceInfo(): String {
        return JSONObject().apply {
            put("ip", hub.hotspot.getLocalIpAddress())
            put("btSupported", hub.bluetooth.isSupported())
            put("btEnabled", hub.bluetooth.isEnabled())
            put("btName", hub.bluetooth.getDeviceName())
            put("model", Build.MODEL)
        }.toString()
    }

    @JavascriptInterface
    fun requestPermissions() {
        activity.runOnUiThread { activity.requestOfflinePermissions() }
    }

    @JavascriptInterface
    fun makeBluetoothDiscoverable() {
        activity.runOnUiThread { activity.requestBluetoothDiscoverable() }
    }

    @JavascriptInterface
    fun openHotspotSettings() {
        activity.runOnUiThread { activity.openTetherSettings() }
    }

    @JavascriptInterface
    fun startHost(roomName: String, hostName: String): String {
        return hub.startHybridHost(roomName, hostName).toString()
    }

    @JavascriptInterface
    fun updateHostMeta(roomName: String, hostName: String, playerCount: Int) {
        hub.updateHostMeta(roomName, hostName, playerCount)
    }

    @JavascriptInterface
    fun startHotspotScan() {
        hub.startHotspotScan()
    }

    @JavascriptInterface
    fun stopHotspotScan() {
        hub.stopHotspotScan()
    }

    @JavascriptInterface
    fun joinViaHotspot(ip: String, port: Int) {
        hub.joinViaHotspot(ip, if (port > 0) port else HotspotTransport.TCP_PORT)
    }

    @JavascriptInterface
    fun getPairedBluetoothDevices(): String {
        return hub.getPairedBluetoothDevices().toString()
    }

    @JavascriptInterface
    fun startBluetoothScan(): Boolean {
        return hub.startBluetoothScan()
    }

    @JavascriptInterface
    fun stopBluetoothScan() {
        hub.stopBluetoothScan()
    }

    @JavascriptInterface
    fun joinViaBluetooth(address: String) {
        hub.joinViaBluetooth(address)
    }

    @JavascriptInterface
    fun sendToPeer(peerId: String, jsonLine: String) {
        hub.sendToPeer(peerId, jsonLine)
    }

    @JavascriptInterface
    fun broadcast(jsonLine: String, excludePeerId: String) {
        hub.broadcast(jsonLine, excludePeerId.ifBlank { null })
    }

    @JavascriptInterface
    fun sendToHost(jsonLine: String) {
        hub.sendToHost(jsonLine)
    }

    @JavascriptInterface
    fun kickPeer(peerId: String) {
        hub.kickPeer(peerId)
    }

    @JavascriptInterface
    fun stopAll() {
        hub.stopAll()
    }

    @JavascriptInterface
    fun haptic(style: String) {
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                vm?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            } ?: return

            if (!vibrator.hasVibrator()) return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val effect = when (style) {
                    "light" -> VibrationEffect.createOneShot(18, 90)
                    "medium" -> VibrationEffect.createOneShot(36, 165)
                    "heavy" -> VibrationEffect.createOneShot(65, 240)
                    "success" -> VibrationEffect.createWaveform(longArrayOf(0, 35, 50, 55), intArrayOf(0, 140, 0, 220), -1)
                    "victory" -> VibrationEffect.createWaveform(longArrayOf(0, 45, 55, 45, 55, 110), intArrayOf(0, 160, 0, 200, 0, 255), -1)
                    else -> VibrationEffect.createOneShot(20, 110)
                }
                vibrator.vibrate(effect)
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(30)
            }
        } catch (_: Exception) {}
    }
}
