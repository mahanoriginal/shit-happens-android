package com.shithappens.offline.network

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothServerSocket
import android.bluetooth.BluetoothSocket
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Multi-Client Bluetooth Classic RFCOMM Transport.
 * Opens 7 parallel RFCOMM service UUID channels so up to 7 friends can connect
 * simultaneously over Bluetooth without needing Google Play Services or Internet!
 */
class BluetoothTransport(
    private val context: Context,
    private val listener: Listener
) {
    interface Listener {
        fun onPeerConnected(peerId: String, transport: String, label: String)
        fun onPeerDisconnected(peerId: String)
        fun onMessageReceived(peerId: String, message: String)
        fun onBluetoothDeviceFound(deviceJson: JSONObject)
        fun onStatus(status: String, detail: String)
        fun onError(message: String)
    }

    companion object {
        // 7 distinct RFCOMM Service UUIDs so the host can hold 7 simultaneous Bluetooth clients
        val CHANNEL_UUIDS: List<UUID> = listOf(
            UUID.fromString("fa87c0d0-afac-11de-8a39-0800200c9a61"),
            UUID.fromString("fa87c0d0-afac-11de-8a39-0800200c9a62"),
            UUID.fromString("fa87c0d0-afac-11de-8a39-0800200c9a63"),
            UUID.fromString("fa87c0d0-afac-11de-8a39-0800200c9a64"),
            UUID.fromString("fa87c0d0-afac-11de-8a39-0800200c9a65"),
            UUID.fromString("fa87c0d0-afac-11de-8a39-0800200c9a66"),
            UUID.fromString("fa87c0d0-afac-11de-8a39-0800200c9a67")
        )
    }

    private val bluetoothManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    private val adapter: BluetoothAdapter? get() = bluetoothManager?.adapter

    private val executor = Executors.newCachedThreadPool()
    private val runningHost = AtomicBoolean(false)
    private val runningGuest = AtomicBoolean(false)
    private val peerCounter = AtomicInteger(0)

    private val serverSockets = ConcurrentHashMap<Int, BluetoothServerSocket>()
    private val clientSockets = ConcurrentHashMap<String, BtConnection>()
    private var guestConnection: BtConnection? = null
    private var discoveryRegistered = false

    private class BtConnection(
        val peerId: String,
        val channelIndex: Int,
        val socket: BluetoothSocket,
        val writer: BufferedWriter
    ) {
        fun sendLine(line: String) {
            synchronized(writer) {
                writer.write(line)
                writer.newLine()
                writer.flush()
            }
        }

        fun closeQuietly() {
            try { socket.close() } catch (_: Exception) {}
        }
    }

    fun isSupported(): Boolean = adapter != null
    fun isEnabled(): Boolean = adapter?.isEnabled == true

    @SuppressLint("MissingPermission")
    fun getDeviceName(): String {
        return try {
            adapter?.name ?: Build.MODEL
        } catch (_: Exception) {
            Build.MODEL
        }
    }

    @SuppressLint("MissingPermission")
    fun getPairedDevicesJson(): JSONArray {
        val arr = JSONArray()
        val bt = adapter ?: return arr
        try {
            val bonded = bt.bondedDevices ?: return arr
            for (d in bonded) {
                arr.put(JSONObject().apply {
                    put("name", d.name ?: "Unknown Device")
                    put("address", d.address)
                    put("paired", true)
                })
            }
        } catch (_: Exception) {}
        return arr
    }

    private val discoveryReceiver = object : BroadcastReceiver() {
        @SuppressLint("MissingPermission")
        override fun onReceive(ctx: Context?, intent: Intent?) {
            if (intent?.action == BluetoothDevice.ACTION_FOUND) {
                val device: BluetoothDevice? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
                }
                if (device != null && !device.address.isNullOrBlank()) {
                    try {
                        val name = device.name ?: return
                        listener.onBluetoothDeviceFound(JSONObject().apply {
                            put("name", name)
                            put("address", device.address)
                            put("paired", device.bondState == BluetoothDevice.BOND_BONDED)
                        })
                    } catch (_: Exception) {}
                }
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun startDiscovery(): Boolean {
        val bt = adapter ?: return false
        if (!bt.isEnabled) return false
        try {
            if (!discoveryRegistered) {
                val filter = IntentFilter(BluetoothDevice.ACTION_FOUND)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    context.registerReceiver(discoveryReceiver, filter, Context.RECEIVER_EXPORTED)
                } else {
                    context.registerReceiver(discoveryReceiver, filter)
                }
                discoveryRegistered = true
            }
            if (bt.isDiscovering) bt.cancelDiscovery()
            return bt.startDiscovery()
        } catch (e: Exception) {
            listener.onError("Bluetooth scan error: ${e.message}")
            return false
        }
    }

    @SuppressLint("MissingPermission")
    fun stopDiscovery() {
        try {
            if (adapter?.isDiscovering == true) adapter?.cancelDiscovery()
        } catch (_: Exception) {}
        if (discoveryRegistered) {
            try { context.unregisterReceiver(discoveryReceiver) } catch (_: Exception) {}
            discoveryRegistered = false
        }
    }

    @SuppressLint("MissingPermission")
    fun startHost(): Boolean {
        stopAll()
        val bt = adapter
        if (bt == null || !bt.isEnabled) {
            return false
        }
        runningHost.set(true)

        // Spin up 7 independent RFCOMM listeners so up to 7 friends can join via Bluetooth
        CHANNEL_UUIDS.forEachIndexed { idx, uuid ->
            executor.execute { acceptChannelLoop(idx, uuid) }
        }
        listener.onStatus("host_bt_ready", getDeviceName())
        return true
    }

    @SuppressLint("MissingPermission")
    private fun acceptChannelLoop(channelIdx: Int, uuid: UUID) {
        val bt = adapter ?: return
        while (runningHost.get()) {
            var ss: BluetoothServerSocket? = null
            try {
                ss = bt.listenUsingInsecureRfcommWithServiceRecord("ShitHappens_$channelIdx", uuid)
                serverSockets[channelIdx] = ss
                val socket = ss.accept() // Blocks until a client connects to this channel
                // Close server socket for this channel while occupied, re-open after client disconnects
                try { ss.close() } catch (_: Exception) {}
                serverSockets.remove(channelIdx)

                if (!runningHost.get()) {
                    try { socket.close() } catch (_: Exception) {}
                    break
                }

                val peerId = "bt_${peerCounter.incrementAndGet()}"
                val writer = BufferedWriter(OutputStreamWriter(socket.outputStream, Charsets.UTF_8))
                val conn = BtConnection(peerId, channelIdx, socket, writer)
                clientSockets[peerId] = conn
                val remoteName = try { socket.remoteDevice?.name ?: "BT Player" } catch (_: Exception) { "BT Player" }
                listener.onPeerConnected(peerId, "bluetooth", remoteName)

                // Read until disconnect, then loop back to re-open this channel for new players!
                readLoop(conn, isHostSide = true)
            } catch (_: Exception) {
                try { ss?.close() } catch (_: Exception) {}
                serverSockets.remove(channelIdx)
                if (!runningHost.get()) break
                try { Thread.sleep(800) } catch (_: InterruptedException) { break }
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun connectToHost(deviceAddress: String) {
        stopAll()
        val bt = adapter
        if (bt == null || !bt.isEnabled) {
            listener.onError("Turn on Bluetooth first!")
            return
        }
        runningGuest.set(true)
        listener.onStatus("connecting", "Connecting via Bluetooth...")

        executor.execute {
            try {
                if (bt.isDiscovering) bt.cancelDiscovery()
                val device = bt.getRemoteDevice(deviceAddress)
                var connectedSocket: BluetoothSocket? = null
                var connectedChannel = -1

                // Try each of the 7 host RFCOMM channels until an open slot accepts us
                for ((idx, uuid) in CHANNEL_UUIDS.withIndex()) {
                    if (!runningGuest.get()) break
                    try {
                        val sock = device.createInsecureRfcommSocketToServiceRecord(uuid)
                        sock.connect()
                        connectedSocket = sock
                        connectedChannel = idx
                        break
                    } catch (_: Exception) {
                        // Channel occupied or not listening; try next UUID
                    }
                }

                if (connectedSocket == null) {
                    runningGuest.set(false)
                    listener.onError("Could not connect to ${device.name ?: deviceAddress}. Make sure the host has opened a room with Bluetooth on.")
                    return@execute
                }

                val writer = BufferedWriter(OutputStreamWriter(connectedSocket.outputStream, Charsets.UTF_8))
                val conn = BtConnection("host_bt", connectedChannel, connectedSocket, writer)
                guestConnection = conn
                val hostLabel = device.name ?: deviceAddress
                listener.onStatus("connected", "Connected via Bluetooth ($hostLabel)")
                listener.onPeerConnected("host_bt", "bluetooth", hostLabel)
                readLoop(conn, isHostSide = false)
            } catch (e: Exception) {
                runningGuest.set(false)
                listener.onError("Bluetooth connection failed: ${e.message}")
            }
        }
    }

    private fun readLoop(conn: BtConnection, isHostSide: Boolean) {
        try {
            val reader = BufferedReader(InputStreamReader(conn.socket.inputStream, Charsets.UTF_8))
            while ((if (isHostSide) runningHost.get() else runningGuest.get()) && conn.socket.isConnected) {
                val line = reader.readLine() ?: break
                if (line.isNotBlank()) {
                    listener.onMessageReceived(conn.peerId, line)
                }
            }
        } catch (_: Exception) {
        } finally {
            conn.closeQuietly()
            if (isHostSide) {
                clientSockets.remove(conn.peerId)
            } else {
                guestConnection = null
                runningGuest.set(false)
            }
            listener.onPeerDisconnected(conn.peerId)
        }
    }

    fun sendToPeer(peerId: String, jsonLine: String) {
        val conn = clientSockets[peerId] ?: return
        executor.execute {
            try {
                conn.sendLine(jsonLine)
            } catch (_: Exception) {
                conn.closeQuietly()
                clientSockets.remove(peerId)
                listener.onPeerDisconnected(peerId)
            }
        }
    }

    fun broadcast(jsonLine: String, excludePeerId: String? = null) {
        for ((pid, _) in clientSockets) {
            if (pid != excludePeerId) sendToPeer(pid, jsonLine)
        }
    }

    fun sendToHost(jsonLine: String) {
        val conn = guestConnection ?: return
        executor.execute {
            try {
                conn.sendLine(jsonLine)
            } catch (_: Exception) {
                conn.closeQuietly()
                guestConnection = null
                runningGuest.set(false)
                listener.onPeerDisconnected("host_bt")
            }
        }
    }

    fun disconnectPeer(peerId: String) {
        clientSockets.remove(peerId)?.closeQuietly()
    }

    fun stopAll() {
        runningHost.set(false)
        runningGuest.set(false)
        stopDiscovery()
        serverSockets.values.forEach { try { it.close() } catch (_: Exception) {} }
        serverSockets.clear()
        clientSockets.values.forEach { it.closeQuietly() }
        clientSockets.clear()
        guestConnection?.closeQuietly()
        guestConnection = null
    }
}
