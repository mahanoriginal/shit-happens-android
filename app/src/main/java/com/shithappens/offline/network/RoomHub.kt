package com.shithappens.offline.network

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Unified Offline Multiplayer Hub.
 * Host simultaneously runs Hotspot (TCP + UDP Discovery) AND Multi-Client Bluetooth RFCOMM,
 * so friends can connect via EITHER Hotspot OR Bluetooth into the exact same game room!
 */
class RoomHub(
    context: Context,
    private val callback: Callback
) : HotspotTransport.Listener, BluetoothTransport.Listener {

    interface Callback {
        fun onEvent(eventType: String, payload: JSONObject)
    }

    val hotspot = HotspotTransport(context, this)
    val bluetooth = BluetoothTransport(context, this)

    @Volatile
    var role: String = "none" // "none" | "host" | "guest_lan" | "guest_bt"
        private set

    fun startHybridHost(roomName: String, hostName: String): JSONObject {
        stopAll()
        role = "host"
        val ip = hotspot.startHost(roomName, hostName)
        val btActive = bluetooth.startHost()
        return JSONObject().apply {
            put("ip", ip)
            put("port", HotspotTransport.TCP_PORT)
            put("btActive", btActive)
            put("btName", bluetooth.getDeviceName())
        }
    }

    fun updateHostMeta(roomName: String, hostName: String, playerCount: Int) {
        hotspot.updateBeaconMeta(roomName, hostName, playerCount)
    }

    fun startHotspotScan() {
        hotspot.startScanning()
    }

    fun stopHotspotScan() {
        hotspot.stopScanning()
    }

    fun joinViaHotspot(ip: String, port: Int = HotspotTransport.TCP_PORT) {
        stopAll()
        role = "guest_lan"
        hotspot.connectToHost(ip, port)
    }

    fun getPairedBluetoothDevices(): JSONArray = bluetooth.getPairedDevicesJson()

    fun startBluetoothScan(): Boolean = bluetooth.startDiscovery()

    fun stopBluetoothScan() = bluetooth.stopDiscovery()

    fun joinViaBluetooth(address: String) {
        stopAll()
        role = "guest_bt"
        bluetooth.connectToHost(address)
    }

    fun sendToPeer(peerId: String, jsonLine: String) {
        if (peerId.startsWith("lan_")) hotspot.sendToPeer(peerId, jsonLine)
        else if (peerId.startsWith("bt_")) bluetooth.sendToPeer(peerId, jsonLine)
    }

    fun broadcast(jsonLine: String, excludePeerId: String? = null) {
        hotspot.broadcast(jsonLine, excludePeerId)
        bluetooth.broadcast(jsonLine, excludePeerId)
    }

    fun sendToHost(jsonLine: String) {
        when (role) {
            "guest_lan" -> hotspot.sendToHost(jsonLine)
            "guest_bt" -> bluetooth.sendToHost(jsonLine)
        }
    }

    fun kickPeer(peerId: String) {
        if (peerId.startsWith("lan_")) hotspot.disconnectPeer(peerId)
        else if (peerId.startsWith("bt_")) bluetooth.disconnectPeer(peerId)
    }

    fun stopAll() {
        role = "none"
        hotspot.stopAll()
        bluetooth.stopAll()
    }

    // ==================== TRANSPORT CALLBACKS ====================

    override fun onPeerConnected(peerId: String, transport: String, label: String) {
        callback.onEvent("PEER_CONNECTED", JSONObject().apply {
            put("peerId", peerId)
            put("transport", transport)
            put("label", label)
        })
    }

    override fun onPeerDisconnected(peerId: String) {
        callback.onEvent("PEER_DISCONNECTED", JSONObject().apply {
            put("peerId", peerId)
        })
    }

    override fun onMessageReceived(peerId: String, message: String) {
        callback.onEvent("MESSAGE", JSONObject().apply {
            put("peerId", peerId)
            put("raw", message)
        })
    }

    override fun onRoomDiscovered(roomJson: JSONObject) {
        callback.onEvent("HOTSPOT_ROOM_FOUND", roomJson)
    }

    override fun onBluetoothDeviceFound(deviceJson: JSONObject) {
        callback.onEvent("BT_DEVICE_FOUND", deviceJson)
    }

    override fun onStatus(status: String, detail: String) {
        callback.onEvent("STATUS", JSONObject().apply {
            put("status", status)
            put("detail", detail)
        })
    }

    override fun onError(message: String) {
        callback.onEvent("ERROR", JSONObject().apply {
            put("message", message)
        })
    }
}
