package com.shithappens.offline.network

import android.content.Context
import android.net.wifi.WifiManager
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class HotspotTransport(
    private val context: Context,
    private val listener: Listener
) {
    interface Listener {
        fun onPeerConnected(peerId: String, transport: String, label: String)
        fun onPeerDisconnected(peerId: String)
        fun onMessageReceived(peerId: String, message: String)
        fun onRoomDiscovered(roomJson: JSONObject)
        fun onStatus(status: String, detail: String)
        fun onError(message: String)
    }

    companion object {
        const val TCP_PORT = 45455
        const val UDP_DISCOVERY_PORT = 45456
    }

    private val executor = Executors.newCachedThreadPool()
    private val runningHost = AtomicBoolean(false)
    private val runningGuest = AtomicBoolean(false)
    private val scanning = AtomicBoolean(false)
    private val peerCounter = AtomicInteger(0)

    private var serverSocket: ServerSocket? = null
    private var beaconSocket: DatagramSocket? = null
    private var scanSocket: DatagramSocket? = null
    private var multicastLock: WifiManager.MulticastLock? = null

    private val clientSockets = ConcurrentHashMap<String, ClientConnection>()
    private var guestConnection: ClientConnection? = null

    @Volatile
    private var beaconRoomName: String = "Shit Happens Room"
    @Volatile
    private var beaconHostName: String = "Host"
    @Volatile
    private var beaconPlayerCount: Int = 1

    private class ClientConnection(
        val peerId: String,
        val socket: Socket,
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

    fun updateBeaconMeta(roomName: String, hostName: String, playerCount: Int) {
        beaconRoomName = roomName
        beaconHostName = hostName
        beaconPlayerCount = playerCount
    }

    fun getLocalIpAddress(): String {
        try {
            val interfaces = NetworkInterface.getNetworkInterfaces() ?: return "192.168.43.1"
            var fallback: String? = null
            for (ni in interfaces) {
                if (!ni.isUp || ni.isLoopback) continue
                val name = ni.name.lowercase()
                val addrs = ni.inetAddresses
                for (addr in addrs) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val ip = addr.hostAddress ?: continue
                        // Prefer hotspot / Wi-Fi interfaces (wlan, ap, swlan)
                        if (name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("wlan")) {
                            return ip
                        }
                        if (fallback == null) fallback = ip
                    }
                }
            }
            return fallback ?: "192.168.43.1"
        } catch (_: Exception) {
            return "192.168.43.1"
        }
    }

    private fun getBroadcastAddresses(): List<InetAddress> {
        val result = LinkedHashSet<InetAddress>()
        try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            if (interfaces != null) {
                for (ni in interfaces) {
                    if (!ni.isUp || ni.isLoopback) continue
                    for (ia in ni.interfaceAddresses) {
                        ia.broadcast?.let { result.add(it) }
                    }
                }
            }
        } catch (_: Exception) {}
        // Common Android hotspot & general broadcast fallbacks
        listOf("255.255.255.255", "192.168.43.255", "192.168.137.255", "192.168.1.255", "192.168.0.255").forEach {
            try { result.add(InetAddress.getByName(it)) } catch (_: Exception) {}
        }
        return result.toList()
    }

    fun startHost(roomName: String, hostName: String): String {
        stopAll()
        beaconRoomName = roomName
        beaconHostName = hostName
        beaconPlayerCount = 1
        runningHost.set(true)

        val localIp = getLocalIpAddress()

        // 1. TCP ServerSocket accepting multiple hotspot clients
        executor.execute {
            try {
                val ss = ServerSocket()
                ss.reuseAddress = true
                ss.bind(InetSocketAddress(TCP_PORT))
                serverSocket = ss
                listener.onStatus("host_lan_ready", "$localIp:$TCP_PORT")

                while (runningHost.get() && !ss.isClosed) {
                    val socket = try {
                        ss.accept()
                    } catch (_: Exception) {
                        break
                    }
                    socket.tcpNoDelay = true
                    val peerId = "lan_${peerCounter.incrementAndGet()}"
                    val writer = BufferedWriter(OutputStreamWriter(socket.getOutputStream(), Charsets.UTF_8))
                    val conn = ClientConnection(peerId, socket, writer)
                    clientSockets[peerId] = conn
                    val remoteIp = socket.inetAddress?.hostAddress ?: "Hotspot Player"
                    listener.onPeerConnected(peerId, "hotspot", remoteIp)

                    executor.execute { readLoop(conn, isHostSide = true) }
                }
            } catch (e: Exception) {
                if (runningHost.get()) {
                    listener.onError("Hotspot server error: ${e.message}")
                }
            }
        }

        // 2. UDP Discovery Beacon so guests auto-detect this room on the hotspot
        executor.execute {
            try {
                val ds = DatagramSocket()
                ds.broadcast = true
                beaconSocket = ds
                while (runningHost.get() && !ds.isClosed) {
                    val ip = getLocalIpAddress()
                    val payload = JSONObject().apply {
                        put("type", "SH_BEACON")
                        put("roomName", beaconRoomName)
                        put("hostName", beaconHostName)
                        put("ip", ip)
                        put("port", TCP_PORT)
                        put("players", beaconPlayerCount)
                    }.toString().toByteArray(Charsets.UTF_8)

                    for (bcast in getBroadcastAddresses()) {
                        try {
                            val packet = DatagramPacket(payload, payload.size, bcast, UDP_DISCOVERY_PORT)
                            ds.send(packet)
                        } catch (_: Exception) {}
                    }
                    try { Thread.sleep(1400) } catch (_: InterruptedException) { break }
                }
            } catch (_: Exception) {}
        }

        return localIp
    }

    fun startScanning() {
        stopScanning()
        scanning.set(true)
        acquireMulticastLock()

        executor.execute {
            try {
                val ds = DatagramSocket(null)
                ds.reuseAddress = true
                ds.bind(InetSocketAddress(UDP_DISCOVERY_PORT))
                ds.soTimeout = 2000
                scanSocket = ds

                val buf = ByteArray(2048)
                while (scanning.get() && !ds.isClosed) {
                    try {
                        val packet = DatagramPacket(buf, buf.size)
                        ds.receive(packet)
                        val text = String(packet.data, 0, packet.length, Charsets.UTF_8).trim()
                        val json = JSONObject(text)
                        if (json.optString("type") == "SH_BEACON") {
                            // Prefer packet source IP if valid
                            val srcIp = packet.address?.hostAddress
                            if (!srcIp.isNullOrBlank()) {
                                json.put("ip", srcIp)
                            }
                            json.put("transport", "hotspot")
                            listener.onRoomDiscovered(json)
                        }
                    } catch (_: java.net.SocketTimeoutException) {
                        // Continue scanning
                    } catch (_: Exception) {}
                }
            } catch (e: Exception) {
                if (scanning.get()) {
                    listener.onError("Hotspot scanner warning: ${e.message}")
                }
            } finally {
                releaseMulticastLock()
            }
        }
    }

    fun stopScanning() {
        scanning.set(false)
        try { scanSocket?.close() } catch (_: Exception) {}
        scanSocket = null
        releaseMulticastLock()
    }

    fun connectToHost(ip: String, port: Int = TCP_PORT) {
        stopAll()
        runningGuest.set(true)
        listener.onStatus("connecting", "Connecting to $ip:$port...")

        executor.execute {
            try {
                val socket = Socket()
                socket.tcpNoDelay = true
                socket.connect(InetSocketAddress(ip.trim(), port), 6000)
                val writer = BufferedWriter(OutputStreamWriter(socket.getOutputStream(), Charsets.UTF_8))
                val conn = ClientConnection("host_lan", socket, writer)
                guestConnection = conn
                listener.onStatus("connected", "Connected via Hotspot ($ip)")
                listener.onPeerConnected("host_lan", "hotspot", ip)
                readLoop(conn, isHostSide = false)
            } catch (e: Exception) {
                if (runningGuest.get()) {
                    runningGuest.set(false)
                    listener.onError("Could not connect to $ip:$port — Make sure you are on the host's Hotspot or Wi-Fi.")
                }
            }
        }
    }

    private fun readLoop(conn: ClientConnection, isHostSide: Boolean) {
        try {
            val reader = BufferedReader(InputStreamReader(conn.socket.getInputStream(), Charsets.UTF_8))
            while ((if (isHostSide) runningHost.get() else runningGuest.get()) && !conn.socket.isClosed) {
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
        for ((pid, conn) in clientSockets) {
            if (pid != excludePeerId) {
                sendToPeer(pid, jsonLine)
            }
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
                listener.onPeerDisconnected("host_lan")
            }
        }
    }

    fun disconnectPeer(peerId: String) {
        clientSockets.remove(peerId)?.closeQuietly()
    }

    fun stopAll() {
        runningHost.set(false)
        runningGuest.set(false)
        stopScanning()
        try { serverSocket?.close() } catch (_: Exception) {}
        serverSocket = null
        try { beaconSocket?.close() } catch (_: Exception) {}
        beaconSocket = null
        clientSockets.values.forEach { it.closeQuietly() }
        clientSockets.clear()
        guestConnection?.closeQuietly()
        guestConnection = null
    }

    private fun acquireMulticastLock() {
        try {
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            if (multicastLock == null && wm != null) {
                multicastLock = wm.createMulticastLock("ShitHappensDiscovery").apply {
                    setReferenceCounted(false)
                }
            }
            multicastLock?.acquire()
        } catch (_: Exception) {}
    }

    private fun releaseMulticastLock() {
        try {
            if (multicastLock?.isHeld == true) multicastLock?.release()
        } catch (_: Exception) {}
    }
}
