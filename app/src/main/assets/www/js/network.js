// ============================================================================
// SHIT HAPPENS OFFLINE — NATIVE ANDROID HOTSPOT + BLUETOOTH BRIDGE
// Zero Internet Required. Bridges JS to RoomHub.kt via window.AndroidBridge.
// ============================================================================

export function getOrCreatePlayerId() {
  let id = localStorage.getItem("sh_offline_player_id");
  if (!id) {
    id = "p_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    localStorage.setItem("sh_offline_player_id", id);
  }
  return id;
}

export class OfflineNetworkManager {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.role = null; // "host" | "guest"
    this.playerPeerMap = new Map();
    this.peerPlayerMap = new Map();
    this.peerTransportMap = new Map();
    this.hasNative = typeof window.AndroidBridge !== "undefined";

    window.__onNativeEvent = (envelopeStr) => {
      try {
        const env = JSON.parse(envelopeStr);
        this._handleNativeEvent(env.event, env.payload || {});
      } catch (e) {
        console.error("Native event parse error:", e);
      }
    };
  }

  _emit(name, ...args) {
    if (typeof this.handlers[name] === "function") this.handlers[name](...args);
  }

  isNativeAvailable() {
    return typeof window.AndroidBridge !== "undefined";
  }

  getDeviceInfo() {
    if (!this.isNativeAvailable()) {
      return { ip: "192.168.43.1", btSupported: false, btEnabled: false, btName: "Browser Preview", model: "Web" };
    }
    try {
      return JSON.parse(window.AndroidBridge.getDeviceInfo());
    } catch {
      return { ip: "192.168.43.1", btSupported: false, btEnabled: false, btName: "Android", model: "Android" };
    }
  }

  requestPermissions() {
    if (this.isNativeAvailable()) window.AndroidBridge.requestPermissions();
  }

  makeBluetoothDiscoverable() {
    if (this.isNativeAvailable()) window.AndroidBridge.makeBluetoothDiscoverable();
  }

  openHotspotSettings() {
    if (this.isNativeAvailable()) window.AndroidBridge.openHotspotSettings();
  }

  startHost(roomName, hostName) {
    if (!this.isNativeAvailable()) {
      throw new Error("Hotspot/Bluetooth hosting requires the installed Android APK. Use Local Pass-and-Play in browser preview.");
    }
    this.destroy();
    this.role = "host";
    const info = JSON.parse(window.AndroidBridge.startHost(roomName, hostName));
    return info;
  }

  updateHostMeta(roomName, hostName, playerCount) {
    if (this.isNativeAvailable() && this.role === "host") {
      window.AndroidBridge.updateHostMeta(roomName, hostName, playerCount);
    }
  }

  startHotspotScan() {
    if (this.isNativeAvailable()) window.AndroidBridge.startHotspotScan();
  }

  stopHotspotScan() {
    if (this.isNativeAvailable()) window.AndroidBridge.stopHotspotScan();
  }

  joinViaHotspot(ip, port = 45455) {
    if (!this.isNativeAvailable()) throw new Error("Requires Android APK.");
    this.destroy();
    this.role = "guest";
    window.AndroidBridge.joinViaHotspot(ip, port);
  }

  getPairedBluetoothDevices() {
    if (!this.isNativeAvailable()) return [];
    try {
      return JSON.parse(window.AndroidBridge.getPairedBluetoothDevices());
    } catch {
      return [];
    }
  }

  startBluetoothScan() {
    if (!this.isNativeAvailable()) return false;
    return Boolean(window.AndroidBridge.startBluetoothScan());
  }

  stopBluetoothScan() {
    if (this.isNativeAvailable()) window.AndroidBridge.stopBluetoothScan();
  }

  joinViaBluetooth(address) {
    if (!this.isNativeAvailable()) throw new Error("Requires Android APK.");
    this.destroy();
    this.role = "guest";
    window.AndroidBridge.joinViaBluetooth(address);
  }

  sendToHost(payload) {
    if (this.isNativeAvailable() && this.role === "guest") {
      window.AndroidBridge.sendToHost(JSON.stringify(payload));
    }
  }

  sendToPeer(peerId, payload) {
    if (this.isNativeAvailable() && this.role === "host") {
      window.AndroidBridge.sendToPeer(peerId, JSON.stringify(payload));
    }
  }

  sendToPlayer(playerId, payload) {
    const peerId = this.playerPeerMap.get(playerId);
    if (peerId) this.sendToPeer(peerId, payload);
  }

  broadcast(payload, excludePeerId = "") {
    if (this.isNativeAvailable() && this.role === "host") {
      window.AndroidBridge.broadcast(JSON.stringify(payload), excludePeerId || "");
    }
  }

  kickPlayer(playerId) {
    const peerId = this.playerPeerMap.get(playerId);
    if (peerId && this.isNativeAvailable()) {
      this.sendToPeer(peerId, { type: "KICKED", reason: "You were removed by the host." });
      setTimeout(() => {
        try { window.AndroidBridge.kickPeer(peerId); } catch {}
      }, 150);
      this.playerPeerMap.delete(playerId);
      this.peerPlayerMap.delete(peerId);
    }
  }

  destroy() {
    this.role = null;
    this.playerPeerMap.clear();
    this.peerPlayerMap.clear();
    this.peerTransportMap.clear();
    if (this.isNativeAvailable()) {
      try { window.AndroidBridge.stopAll(); } catch {}
    }
  }

  _handleNativeEvent(event, payload) {
    switch (event) {
      case "PEER_CONNECTED":
        this.peerTransportMap.set(payload.peerId, payload.transport);
        this._emit("onPeerConnected", payload.peerId, payload.transport, payload.label);
        break;
      case "PEER_DISCONNECTED": {
        const leftPlayerId = this.peerPlayerMap.get(payload.peerId) || null;
        this.peerPlayerMap.delete(payload.peerId);
        if (leftPlayerId && this.playerPeerMap.get(leftPlayerId) === payload.peerId) {
          this.playerPeerMap.delete(leftPlayerId);
        }
        this._emit("onPeerDisconnected", payload.peerId, leftPlayerId);
        break;
      }
      case "MESSAGE": {
        try {
          const data = JSON.parse(payload.raw);
          if (data && data.playerId && this.role === "host") {
            this.playerPeerMap.set(data.playerId, payload.peerId);
            this.peerPlayerMap.set(payload.peerId, data.playerId);
          }
          this._emit("onMessage", data, payload.peerId);
        } catch (e) {
          console.error("Bad JSON from peer:", e);
        }
        break;
      }
      case "HOTSPOT_ROOM_FOUND":
        this._emit("onHotspotRoomFound", payload);
        break;
      case "BT_DEVICE_FOUND":
        this._emit("onBluetoothDeviceFound", payload);
        break;
      case "STATUS":
        this._emit("onStatus", payload.status, payload.detail);
        break;
      case "ERROR":
        this._emit("onError", payload.message || "Connection error");
        break;
      case "PERMISSIONS_UPDATED":
        this._emit("onPermissionsUpdated", payload);
        break;
    }
  }
}
