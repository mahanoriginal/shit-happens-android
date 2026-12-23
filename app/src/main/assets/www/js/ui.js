// ============================================================================
// SHIT HAPPENS OFFLINE ANDROID — UI CONTROLLER
// Dual Hotspot + Multi-Client Bluetooth Offline Room + Tactile Visual Effects
// ============================================================================

import { PACK_META, MASTER_PROMPTS, MASTER_RESPONSES } from "./cards.js";
import { OfflineNetworkManager, getOrCreatePlayerId } from "./network.js";
import { GameEngine } from "./game.js";
import { sound } from "./sound.js";
import { fx } from "./fx.js";

const AVATARS = ["💩", "🤡", "💀", "🔥", "🤮", "😈", "🦝", "🍺", "🧻", "🚨", "🧠", "⚡"];
const EMOTES = ["💀", "😂", "🤮", "🔥", "🤡", "🚨", "🙏", "💩"];
// Avatar emblems: stored/synced value remains the legacy emoji string so
// old-version guests/hosts keep working; rendering maps it to an SVG emblem.
const EMBLEM_PATHS = {
  "💩": '<path d="M24 6c3 6-4 7-2 12 7-3 13 2 13 8H13c0-6 6-11 13-8 2-5-5-6-2-12Z" fill="#8a5a2b" stroke="#000" stroke-width="2.5"/><circle cx="19" cy="31" r="2.2" fill="#f2ead8"/><circle cx="29" cy="31" r="2.2" fill="#f2ead8"/><path d="M18 38h12" stroke="#f2ead8" stroke-width="2.6"/>',
  "🤡": '<circle cx="24" cy="24" r="16" fill="#f2ead8" stroke="#000" stroke-width="2.5"/><circle cx="24" cy="27" r="4.5" fill="#d92323" stroke="#000" stroke-width="2"/><path d="M14 17l6 4M34 17l-6 4" stroke="#000" stroke-width="3"/><path d="M15 36c5 4 13 4 18 0" fill="none" stroke="#d92323" stroke-width="3"/>',
  "💀": '<path d="M24 5a15 15 0 0 1 15 15c0 6-3 9-6 11v6H15v-6c-3-2-6-5-6-11A15 15 0 0 1 24 5Z" fill="#f2ead8" stroke="#000" stroke-width="2.5"/><circle cx="17" cy="23" r="4" fill="#0b0b0d"/><circle cx="31" cy="23" r="4" fill="#0b0b0d"/><path d="M24 27l-2.5 6h5Z" fill="#0b0b0d"/><path d="M19 37v5M24 37v5M29 37v5" stroke="#000" stroke-width="2.4"/>',
  "🔥": '<path d="M24 3c2 9 12 13 12 24a12 12 0 0 1-24 0c0-6 3-9 6-13 1 4 3 6 5 7-1-7 0-13 1-18Z" fill="#d92323" stroke="#000" stroke-width="2.5"/><path d="M24 20c1 5 6 7 6 12a6 6 0 0 1-12 0c0-5 4-7 6-12Z" fill="#ffc400"/>',
  "🤮": '<circle cx="24" cy="21" r="14" fill="#7da33a" stroke="#000" stroke-width="2.5"/><path d="M15 17l6 4M33 17l-6 4" stroke="#000" stroke-width="3"/><path d="M17 30h14l-2 12H19Z" fill="#a8c256" stroke="#000" stroke-width="2.5"/>',
  "😈": '<path d="M10 6l7 9M38 6l-7 9" stroke="#d92323" stroke-width="5" stroke-linecap="square"/><circle cx="24" cy="26" r="15" fill="#7a0e0e" stroke="#000" stroke-width="2.5"/><path d="M14 22l7 3M34 22l-7 3" stroke="#ffc400" stroke-width="3"/><path d="M15 34c5 4 13 4 18 0l-4 5-3-4-4 4-3-4Z" fill="#f2ead8"/>',
  "🦝": '<path d="M9 10l9 5M39 10l-9 5" stroke="#8a8f98" stroke-width="6" stroke-linecap="square"/><circle cx="24" cy="26" r="15" fill="#8a8f98" stroke="#000" stroke-width="2.5"/><path d="M9 24h30l-4 8H13Z" fill="#141419"/><circle cx="18" cy="27" r="2" fill="#f2ead8"/><circle cx="30" cy="27" r="2" fill="#f2ead8"/><path d="M20 38h8" stroke="#000" stroke-width="2.6"/>',
  "🍺": '<path d="M12 12h20v28H12Z" fill="#ffc400" stroke="#000" stroke-width="2.5"/><path d="M32 18h6a5 5 0 0 1 0 12h-6" fill="none" stroke="#f2ead8" stroke-width="4"/><path d="M10 12c0-5 6-6 8-3 2-4 9-4 11 0 3-2 7 0 6 3Z" fill="#f2ead8" stroke="#000" stroke-width="2.2"/><path d="M18 20v14M25 20v14" stroke="#c79400" stroke-width="3.4"/>',
  "🧻": '<rect x="13" y="8" width="22" height="26" fill="#f2ead8" stroke="#000" stroke-width="2.5"/><ellipse cx="24" cy="10" rx="8" ry="3.4" fill="#cbbfa5" stroke="#000" stroke-width="2"/><path d="M18 34v9h12v-9" fill="#e6dcc4" stroke="#000" stroke-width="2.2"/><path d="M17 20h14M17 27h14" stroke="#cbbfa5" stroke-width="2.6"/>',
  "🚨": '<path d="M13 38a11 11 0 0 1 22 0Z" fill="#d92323" stroke="#000" stroke-width="2.5"/><rect x="9" y="38" width="30" height="5" fill="#26262e" stroke="#000" stroke-width="2"/><path d="M24 8V3M8 16L4 12M40 16l4-4" stroke="#ffc400" stroke-width="3.4" stroke-linecap="square"/><path d="M19 24a6 6 0 0 1 4-5" fill="none" stroke="#ffb3ab" stroke-width="3"/>',
  "🧠": '<path d="M17 8a8 8 0 0 0-8 9 8 8 0 0 0 3 14 8 8 0 0 0 12 5V13a8 8 0 0 0-7-5ZM31 8a8 8 0 0 1 8 9 8 8 0 0 1-3 14 8 8 0 0 1-12 5V13a8 8 0 0 1 7-5Z" fill="#c96f7b" stroke="#000" stroke-width="2.4"/><path d="M14 18c3-2 6 0 6 3M34 18c-3-2-6 0-6 3" fill="none" stroke="#7a2e38" stroke-width="2.4"/>',
  "⚡": '<path d="M27 2 9 28h11l-4 18L36 18H24Z" fill="#ffc400" stroke="#000" stroke-width="2.5" stroke-linejoin="round"/>',
  "🤖": '<rect x="10" y="14" width="28" height="22" fill="#8a8f98" stroke="#000" stroke-width="2.5"/><path d="M24 14V6M18 6h12" stroke="#ffc400" stroke-width="3.4"/><circle cx="18" cy="24" r="3" fill="#d92323"/><circle cx="30" cy="24" r="3" fill="#d92323"/><path d="M17 32h14" stroke="#000" stroke-width="3"/>',
  "😂": '<circle cx="24" cy="24" r="16" fill="#ffc400" stroke="#000" stroke-width="2.5"/><path d="M13 20l7 4M35 20l-7 4" stroke="#000" stroke-width="3"/><path d="M14 31c6 6 14 6 20 0l-3 7H17Z" fill="#7a0e0e" stroke="#000" stroke-width="2"/>',
  "🙏": '<path d="M24 4l7 20v18H17V24Z" fill="#f2ead8" stroke="#000" stroke-width="2.5"/><path d="M24 4v38M17 24l7-6 7 6" fill="none" stroke="#c79400" stroke-width="2.6"/>'
};
function avatarSvg(value) {
  const inner = EMBLEM_PATHS[value] || EMBLEM_PATHS["💀"];
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;
}
// Purely presentational deterministic Misery Index (12–100) for physical card badges.
// Does not modify cards.js or GameEngine scoring logic.
function getCardMiseryMeta(card) {
  const seed = String((card && (card.id || card.text)) || "x");
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const packBias = { core: 18, social: 28, modern: 34, romance: 44, biohazard: 52, custom: 40 };
  const base = packBias[card && card.pack] ?? 30;
  const score = Math.min(100, Math.max(12, base + (Math.abs(h) % (101 - base))));
  const tier = score >= 85 ? "lethal" : score >= 65 ? "cursed" : score >= 45 ? "brutal" : "mild";
  return { score, tier };
}
const ICON_RULES = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 6h24l6 8v28H10Z" fill="none" stroke="#f2ead8" stroke-width="3.4"/><path d="M16 18h16M16 26h16M16 34h10" stroke="#ffc400" stroke-width="3.4"/></svg>';
const ICON_SOUND_ON = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 19h8l12-11v32L16 29H8Z" fill="#ffc400" stroke="#000" stroke-width="2.4"/><path d="M33 16a10 10 0 0 1 0 16M37 11a16 16 0 0 1 0 26" fill="none" stroke="#f2ead8" stroke-width="3.4"/></svg>';
const ICON_SOUND_OFF = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 19h8l12-11v32L16 29H8Z" fill="#5a5750" stroke="#000" stroke-width="2.4"/><path d="M33 17l10 14M43 17L33 31" stroke="#d92323" stroke-width="4"/></svg>';


class AppController {
  constructor() {
    this.myId = getOrCreatePlayerId();
    this.myName = localStorage.getItem("sh_name") || "";
    this.myAvatar = localStorage.getItem("sh_avatar") || AVATARS[Math.floor(Math.random() * AVATARS.length)];
    this.role = null; // "host" | "guest" | "local"
    this.viewState = null;
    this.selectedCardId = null;
    this.prevPhaseKey = null;
    this.timerRAF = null;
    this._lastTimerTickSec = null;
    this._tapGuardUntil = 0;
    this.localRevealedPlayerId = null;
    this.hostInfo = null; // { ip, port, btActive, btName }

    this.discoveredHotspotRooms = new Map(); // ip -> { roomName, hostName, ip, port, players, lastSeen }
    this.discoveredBtDevices = new Map();    // address -> { name, address, paired }

    this.engine = new GameEngine(() => this._onHostStateUpdate());
    this.net = new OfflineNetworkManager({
      onPeerConnected: (peerId, transport, label) => this._onPeerConnected(peerId, transport, label),
      onPeerDisconnected: (peerId, playerId) => this._onPeerDisconnected(peerId, playerId),
      onMessage: (data, peerId) => this._onNetMessage(data, peerId),
      onHotspotRoomFound: (room) => this._onHotspotRoomFound(room),
      onBluetoothDeviceFound: (dev) => this._onBtDeviceFound(dev),
      onStatus: (status, detail) => this._onNetStatus(status, detail),
      onError: (msg) => {
        this._setJoinStatus("");
        this.showToast(msg, "error");
      },
      onPermissionsUpdated: () => this._refreshDeviceChips()
    });

    this._cacheDOM();
    this._bindEvents();
    fx.init();
    this._initLanding();
  }

  _cacheDOM() {
    this.$ = (id) => document.getElementById(id);
    this.screens = {
      landing: this.$("screen-landing"),
      joinHotspot: this.$("screen-join-hotspot"),
      joinBluetooth: this.$("screen-join-bluetooth"),
      lobby: this.$("screen-lobby"),
      game: this.$("screen-game"),
      gameover: this.$("screen-gameover")
    };
  }

  _initLanding() {
    this.$("input-name").value = this.myName;
    this._renderAvatarPicker();
    this._updateMuteBtn();
    this.$("btn-rules").innerHTML = ICON_RULES;
    this._refreshDeviceChips();
  }

  _refreshDeviceChips() {
    const info = this.net.getDeviceInfo();
    const chip = this.$("device-status-bar");
    if (!chip) return;
    chip.innerHTML = `
      <span class="badge badge-dim">IP ${this._esc(info.ip)}</span>
      <span class="badge ${info.btEnabled ? "badge-lime" : "badge-red"}">BT ${info.btEnabled ? this._esc(info.btName) : "OFF"}</span>
    `;
  }

  _renderAvatarPicker() {
    const container = this.$("avatar-picker");
    container.innerHTML = "";
    AVATARS.forEach((em) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "avatar-btn" + (em === this.myAvatar ? " active" : "");
      btn.innerHTML = avatarSvg(em);
      btn.setAttribute("aria-label", "Avatar emblem");
      btn.addEventListener("click", () => {
        sound.playClick();
        this.myAvatar = em;
        localStorage.setItem("sh_avatar", em);
        this._renderAvatarPicker();
        this.$("modal-avatar").classList.add("hidden");
      });
      container.appendChild(btn);
    });
    const badge = this.$("btn-avatar");
    if (badge) badge.innerHTML = avatarSvg(this.myAvatar);
  }

  _bindEvents() {
    // Top bar
    this.$("btn-mute").addEventListener("click", () => { sound.toggleMute(); this._updateMuteBtn(); });
    this.$("btn-rules").addEventListener("click", () => { sound.playClick(); this.$("modal-rules").classList.remove("hidden"); });
    this.$("btn-close-rules").addEventListener("click", () => { sound.playClick(); this.$("modal-rules").classList.add("hidden"); });
    this.$("modal-rules").addEventListener("click", (e) => { if (e.target === this.$("modal-rules")) this.$("modal-rules").classList.add("hidden"); });
    this.$("btn-avatar").addEventListener("click", () => { sound.playClick(); this.$("modal-avatar").classList.remove("hidden"); });
    this.$("btn-close-avatar").addEventListener("click", () => { sound.playClick(); this.$("modal-avatar").classList.add("hidden"); });
    this.$("modal-avatar").addEventListener("click", (e) => { if (e.target === this.$("modal-avatar")) this.$("modal-avatar").classList.add("hidden"); });

    // Landing
    this.$("btn-host-offline").addEventListener("click", () => this.handleHostOfflineRoom());
    this.$("btn-open-join-hotspot").addEventListener("click", () => this.openHotspotJoinScreen());
    this.$("btn-open-join-bt").addEventListener("click", () => this.openBluetoothJoinScreen());
    this.$("btn-play-local").addEventListener("click", () => this.handleStartLocalLobby());
    this.$("btn-open-hotspot-settings").addEventListener("click", () => { sound.playClick(); this.net.openHotspotSettings(); });

    // Join Hotspot Screen
    this.$("btn-back-hotspot").addEventListener("click", () => {
      sound.playClick();
      this.net.stopHotspotScan();
      this.showScreen("landing");
    });
    this.$("btn-rescan-hotspot").addEventListener("click", () => {
      sound.playClick();
      this.discoveredHotspotRooms.clear();
      this._renderHotspotRooms();
      this.net.startHotspotScan();
      this.showToast("Scanning your Hotspot / Wi-Fi for rooms...", "info");
    });
    this.$("btn-manual-ip-join").addEventListener("click", () => {
      const ip = this.$("input-manual-ip").value.trim();
      if (!ip) { this.showToast("Enter the host's IP address (e.g. 192.168.43.1)", "error"); return; }
      this.handleJoinViaHotspot(ip, 45455);
    });

    // Join Bluetooth Screen
    this.$("btn-back-bt").addEventListener("click", () => {
      sound.playClick();
      this.net.stopBluetoothScan();
      this.showScreen("landing");
    });
    this.$("btn-scan-bt").addEventListener("click", () => {
      sound.playClick();
      this._loadPairedBtDevices();
      const ok = this.net.startBluetoothScan();
      this.showToast(ok ? "Scanning nearby Bluetooth phones..." : "Turn on Bluetooth & grant permissions first!", ok ? "info" : "error");
    });
    this.$("btn-bt-perms").addEventListener("click", () => {
      sound.playClick();
      this.net.requestPermissions();
    });

    // Lobby
    this.$("btn-bt-discoverable").addEventListener("click", () => {
      sound.playClick();
      this.net.makeBluetoothDiscoverable();
      this.showToast("Making your phone discoverable for 5 minutes!", "info");
    });
    this.$("btn-lobby-hotspot-settings").addEventListener("click", () => {
      sound.playClick();
      this.net.openHotspotSettings();
    });
    this.$("btn-start-game").addEventListener("click", () => this.handleStartGame());
    this.$("btn-leave-lobby").addEventListener("click", () => this.handleLeaveRoom());
    this.$("btn-add-local-player").addEventListener("click", () => this.handleAddLocalPlayer());
    this.$("btn-add-bot").addEventListener("click", () => this.handleAddBotPlayer());
    this.$("input-local-player").addEventListener("keydown", (e) => { if (e.key === "Enter") this.handleAddLocalPlayer(); });

    this.$("setting-handsize").addEventListener("change", (e) => {
      if (this.role === "host" || this.role === "local") this.engine.updateSettings({ handSize: Number(e.target.value) });
    });
    this.$("setting-target").addEventListener("change", (e) => {
      if (this.role === "host" || this.role === "local") this.engine.updateSettings({ targetScore: Number(e.target.value) });
    });
    this.$("setting-timer").addEventListener("change", (e) => {
      if (this.role === "host" || this.role === "local") this.engine.updateSettings({ roundTimerSec: Number(e.target.value) });
    });

    this.$("btn-toggle-custom").addEventListener("click", () => { sound.playClick(); this.$("custom-builder-box").classList.toggle("hidden"); });
    this.$("btn-add-custom-response").addEventListener("click", () => this.handleAddCustomResponse());
    this.$("btn-add-custom-prompt").addEventListener("click", () => this.handleAddCustomPrompt());
    this.$("btn-import-cards").addEventListener("click", () => {
      if (this.role !== "host" && this.role !== "local") { this.showToast("Only the host can import cards into the deck.", "error"); return; }
      sound.playClick(); this.$("input-import-cards").click();
    });
    this.$("input-import-cards").addEventListener("change", (e) => this.handleImportCardsFile(e.target.files[0]));
    this.$("btn-export-cards").addEventListener("click", () => this.handleExportCards());
    this.$("btn-copy-ai-prompt").addEventListener("click", () => this.handleCopyAiPrompt());
    this.$("btn-clear-imported").addEventListener("click", () => this.handleClearImported());

    // Active Game
    this.$("btn-lock-card").addEventListener("click", () => this.handleLockInCard());
    this.$("btn-reroll-hand").addEventListener("click", () => this.handleRerollHand());
    this.$("btn-host-force").addEventListener("click", () => this.handleHostForceAdvance());
    this.$("btn-next-round").addEventListener("click", () => this.handleNextRound());
    this.$("btn-next-round-top").addEventListener("click", () => this.handleNextRound());
    this.$("btn-local-reveal").addEventListener("click", () => this.handleLocalReveal());
    this.$("btn-leave-game").addEventListener("click", () => { if (confirm("Leave the match?")) this.handleLeaveRoom(); });
    this.$("btn-toggle-log").addEventListener("click", () => { sound.playClick(); this.$("side-drawer").classList.toggle("open"); });
    this.$("btn-close-drawer").addEventListener("click", () => { this.$("side-drawer").classList.remove("open"); });
    this.$("btn-send-chat").addEventListener("click", () => this.handleSendChat());
    this.$("input-chat").addEventListener("keydown", (e) => { if (e.key === "Enter") this.handleSendChat(); });

    const emoteBar = this.$("emote-bar");
    emoteBar.innerHTML = "";
    EMOTES.forEach((em) => {
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "emote-btn"; btn.innerHTML = avatarSvg(em);
      btn.addEventListener("click", () => this.handleSendEmote(em));
      emoteBar.appendChild(btn);
    });

    // Game Over
    this.$("btn-play-again").addEventListener("click", () => {
      sound.playClick();
      if (this.role === "host" || this.role === "local") this.engine.resetToLobby(true);
    });
    this.$("btn-gameover-home").addEventListener("click", () => this.handleLeaveRoom());
  }

  handleHardwareBack() {
    if (!this.$("modal-avatar").classList.contains("hidden")) {
      this.$("modal-avatar").classList.add("hidden");
      return true;
    }
    if (!this.$("modal-rules").classList.contains("hidden")) {
      this.$("modal-rules").classList.add("hidden");
      return true;
    }
    if (this.$("side-drawer").classList.contains("open")) {
      this.$("side-drawer").classList.remove("open");
      return true;
    }
    if (!this.screens.joinHotspot.classList.contains("hidden")) {
      this.net.stopHotspotScan();
      this.showScreen("landing");
      return true;
    }
    if (!this.screens.joinBluetooth.classList.contains("hidden")) {
      this.net.stopBluetoothScan();
      this.showScreen("landing");
      return true;
    }
    if (!this.screens.lobby.classList.contains("hidden")) {
      this.handleLeaveRoom();
      return true;
    }
    if (!this.screens.game.classList.contains("hidden")) {
      if (confirm("Exit the current match?")) this.handleLeaveRoom();
      return true;
    }
    return false;
  }

  _updateMuteBtn() { this.$("btn-mute").innerHTML = sound.muted ? ICON_SOUND_OFF : ICON_SOUND_ON; }

  _getValidatedName() {
    const raw = this.$("input-name").value.trim();
    const name = raw.slice(0, 18) || `Player${Math.floor(10 + Math.random() * 89)}`;
    this.myName = name;
    localStorage.setItem("sh_name", name);
    this.$("input-name").value = name;
    return name;
  }

  showScreen(key) {
    Object.entries(this.screens).forEach(([k, el]) => el.classList.toggle("hidden", k !== key));
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  showToast(message, type = "info") {
    if (type === "error") sound.playFail();
    const container = this.$("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => { toast.classList.add("fade-out"); setTimeout(() => toast.remove(), 300); }, 3200);
  }

  _setJoinStatus(text) {
    const el1 = this.$("hotspot-join-status");
    const el2 = this.$("bt-join-status");
    if (el1) { el1.textContent = text; el1.classList.toggle("hidden", !text); }
    if (el2) { el2.textContent = text; el2.classList.toggle("hidden", !text); }
  }

  // ==================== OFFLINE HOST / JOIN FLOWS ====================

  handleHostOfflineRoom() {
    sound.playSlam(); fx.impactFlash("rgba(217,35,35,0.30)"); fx.shakeScreen(true);
    const name = this._getValidatedName();
    try {
      const info = this.net.startHost(`${name}'s Room`, name);
      this.hostInfo = info;
      this.role = "host";
      this.engine.initRoom({
        mode: "offline",
        roomCode: info.ip,
        hostPlayer: { id: this.myId, name, avatar: this.myAvatar }
      });
      fx.burstSparks();
      this.showToast("Offline Room Live! Friends can join via Hotspot OR Bluetooth.", "success");
    } catch (err) {
      this.showToast(err.message || "Could not start host.", "error");
    }
  }

  openHotspotJoinScreen() {
    sound.playClick();
    this._getValidatedName();
    this.discoveredHotspotRooms.clear();
    this._renderHotspotRooms();
    this._setJoinStatus("");
    this.showScreen("joinHotspot");
    this.net.startHotspotScan();
  }

  openBluetoothJoinScreen() {
    sound.playClick();
    this._getValidatedName();
    this.discoveredBtDevices.clear();
    this._loadPairedBtDevices();
    this._setJoinStatus("");
    this.showScreen("joinBluetooth");
    this.net.startBluetoothScan();
  }

  _loadPairedBtDevices() {
    const paired = this.net.getPairedBluetoothDevices();
    paired.forEach((d) => this.discoveredBtDevices.set(d.address, d));
    this._renderBtDevices();
  }

  _onHotspotRoomFound(room) {
    this.discoveredHotspotRooms.set(room.ip, { ...room, lastSeen: Date.now() });
    this._renderHotspotRooms();
  }

  _renderHotspotRooms() {
    const list = this.$("hotspot-rooms-list");
    list.innerHTML = "";
    const rooms = Array.from(this.discoveredHotspotRooms.values());
    if (rooms.length === 0) {
      list.innerHTML = `<div class="radar-empty"><div class="radar-pulse"></div><p>Listening for rooms on your Hotspot / Wi-Fi...</p><small>Connect to the host's Mobile Hotspot first, then their room pops up right here automatically.</small></div>`;
      return;
    }
    rooms.forEach((r) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "discovered-card";
      card.innerHTML = `
        <div class="dc-left">
          <span class="dc-icon">HS</span>
          <div>
            <div class="dc-title">${this._esc(r.roomName || r.hostName)}</div>
            <div class="dc-sub">Host: ${this._esc(r.hostName)} • ${this._esc(r.ip)} • ${r.players || 1} player(s)</div>
          </div>
        </div>
        <span class="badge badge-yellow">JOIN →</span>
      `;
      card.addEventListener("click", () => this.handleJoinViaHotspot(r.ip, r.port || 45455));
      list.appendChild(card);
    });
  }

  handleJoinViaHotspot(ip, port = 45455) {
    sound.playClick();
    this._getValidatedName();
    this._setJoinStatus(`Connecting to ${ip}...`);
    try {
      this.net.joinViaHotspot(ip, port);
    } catch (err) {
      this._setJoinStatus("");
      this.showToast(err.message, "error");
    }
  }

  _onBtDeviceFound(dev) {
    this.discoveredBtDevices.set(dev.address, dev);
    this._renderBtDevices();
  }

  _renderBtDevices() {
    const list = this.$("bt-devices-list");
    list.innerHTML = "";
    const devs = Array.from(this.discoveredBtDevices.values()).sort((a, b) => (b.paired ? 1 : 0) - (a.paired ? 1 : 0));
    if (devs.length === 0) {
      list.innerHTML = `<div class="radar-empty"><div class="radar-pulse"></div><p>No Bluetooth phones found yet.</p><small>Tap "Scan Nearby Phones" or make sure Bluetooth is enabled and the host tapped "Make Discoverable".</small></div>`;
      return;
    }
    devs.forEach((d) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "discovered-card";
      card.innerHTML = `
        <div class="dc-left">
          <span class="dc-icon">BT</span>
          <div>
            <div class="dc-title">${this._esc(d.name || "Android Phone")}</div>
            <div class="dc-sub">${this._esc(d.address)} ${d.paired ? "• Paired" : "• Nearby"}</div>
          </div>
        </div>
        <span class="badge badge-yellow">CONNECT →</span>
      `;
      card.addEventListener("click", () => this.handleJoinViaBluetooth(d.address, d.name));
      list.appendChild(card);
    });
  }

  handleJoinViaBluetooth(address, name) {
    sound.playClick();
    this._getValidatedName();
    this._setJoinStatus(`Connecting via Bluetooth to ${name || address}...`);
    try {
      this.net.joinViaBluetooth(address);
    } catch (err) {
      this._setJoinStatus("");
      this.showToast(err.message, "error");
    }
  }

  handleStartLocalLobby() {
    sound.playClick();
    const name = this._getValidatedName();
    this.net.destroy();
    this.role = "local";
    this.engine.initRoom({
      mode: "local",
      roomCode: "PASS & PLAY",
      hostPlayer: { id: this.myId, name, avatar: this.myAvatar }
    });
    this.showToast("Pass-and-Play ready! Add at least 1 more player.", "info");
  }

  handleAddBotPlayer() {
    if (this.role !== "local") return;
    sound.playClick();
    const botNum = this.engine.state.players.filter((p) => p.isBot).length + 1;
    const res = this.engine.addPlayer({
      id: "bot_" + Date.now() + "_" + botNum,
      name: `ChaosBot ${botNum}`,
      avatar: "🤖",
      isHost: false,
      isBot: true
    });
    if (!res.ok) this.showToast(res.error, "error");
  }

  handleAddLocalPlayer() {
    if (this.role !== "local") return;
    const input = this.$("input-local-player");
    const name = input.value.trim();
    if (!name) return;
    sound.playClick();
    const res = this.engine.addPlayer({
      id: "local_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      name, avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)], isHost: false
    });
    if (!res.ok) this.showToast(res.error, "error");
    input.value = "";
  }

  handleLeaveRoom() {
    sound.playClick();
    this.net.destroy();
    this.engine._stopTimer();
    this.role = null; this.viewState = null; this.selectedCardId = null; this.localRevealedPlayerId = null;
    this.$("net-pill").classList.add("hidden");
    this.showScreen("landing");
    this._refreshDeviceChips();
  }

  // ==================== NETWORK EVENTS ====================

  _onNetStatus(status, detail) {
    const pill = this.$("net-pill");
    pill.classList.remove("hidden", "status-connected", "status-connecting", "status-disconnected");
    if (status === "connected" || status === "host_lan_ready" || status === "host_bt_ready") {
      pill.classList.add("status-connected");
      pill.textContent = `● ${detail}`;
    } else if (status === "connecting") {
      pill.classList.add("status-connecting");
      pill.textContent = `○ Connecting...`;
    } else {
      pill.classList.add("status-disconnected");
      pill.textContent = `✕ Offline`;
    }
  }

  _onPeerConnected(peerId, transport, label) {
    if (this.role === "guest") {
      this._setJoinStatus("");
      this.net.sendToHost({
        type: "JOIN",
        playerId: this.myId,
        name: this.myName,
        avatar: this.myAvatar,
        transport
      });
      this.showToast(`Connected via ${transport === "bluetooth" ? "Bluetooth" : "Hotspot"}!`, "success");
    } else if (this.role === "host") {
      this.showToast(`Friend connected via ${transport === "bluetooth" ? "Bluetooth" : "Hotspot"}!`, "info");
    }
  }

  _onPeerDisconnected(peerId, playerId) {
    if (this.role === "host" && playerId) {
      this.engine.markDisconnected(playerId);
    } else if (this.role === "guest") {
      this.showToast("Disconnected from host.", "error");
      this.handleLeaveRoom();
    }
  }

  _onNetMessage(data, peerId) {
    if (this.role === "host") {
      switch (data.type) {
        case "JOIN": {
          const res = this.engine.addPlayer({ id: data.playerId, name: data.name, avatar: data.avatar, isHost: false });
          if (!res.ok) this.net.sendToPeer(peerId, { type: "JOIN_ERROR", error: res.error });
          else this.net.sendToPeer(peerId, { type: "STATE", state: this.engine.getStateForPlayer(data.playerId) });
          break;
        }
        case "SUBMIT_CARD": this.engine.submitCard(data.playerId, data.cardId); break;
        case "REROLL_HAND": this.engine.rerollHand(data.playerId); break;
        case "VOTE": this.engine.submitVote(data.playerId, data.subId); break;
        case "NEXT_ROUND": this.engine.advanceAfterResults(); break;
        case "ADD_CUSTOM_RESPONSE": this.engine.addCustomResponse(data.card); break;
        case "ADD_CUSTOM_PROMPT": this.engine.addCustomPrompt(data.prompt); break;
        case "EMOTE": this._spawnFloatingEmote(data.emoji, data.senderName); this.net.broadcast(data, peerId); break;
        case "CHAT": this.engine._pushLog(`${data.senderName}: ${String(data.text || "").slice(0, 140)}`); this.engine._notify(); break;
      }
      return;
    }

    if (this.role === "guest") {
      switch (data.type) {
        case "STATE": this._applyState(data.state); break;
        case "JOIN_ERROR": this.showToast(data.error || "Could not join room.", "error"); this.handleLeaveRoom(); break;
        case "KICKED": this.showToast(data.reason || "Removed by host.", "error"); this.handleLeaveRoom(); break;
        case "EMOTE": this._spawnFloatingEmote(data.emoji, data.senderName); break;
      }
    }
  }

  _onHostStateUpdate() {
    if (this.role === "host") {
      this.net.updateHostMeta(`${this.myName}'s Room`, this.myName, this.engine.state.players.length);
      this.engine.state.players.forEach((p) => {
        if (p.id !== this.myId && p.connected) {
          this.net.sendToPlayer(p.id, { type: "STATE", state: this.engine.getStateForPlayer(p.id) });
        }
      });
      this._applyState(this.engine.getStateForPlayer(this.myId));
      return;
    }
    if (this.role === "local") {
      const activeLocalId = this._getCurrentLocalActorId();
      this._applyState(this.engine.getStateForPlayer(activeLocalId));
    }
  }

  _getCurrentLocalActorId() {
    const s = this.engine.state;
    if (s.phase === "picking") {
      const submitted = new Set(s.submissions.map((x) => x.playerId));
      const next = s.players.find((p) => !p.isBot && !submitted.has(p.id));
      return next ? next.id : this.myId;
    }
    if (s.phase === "voting") {
      const next = s.players.find((p) => !p.isBot && !s.votes[p.id]);
      return next ? next.id : this.myId;
    }
    return this.myId;
  }

  // ==================== GAMEPLAY ACTIONS ====================

  handleStartGame() {
    sound.playClick();
    if (this.role !== "host" && this.role !== "local") return;
    this.localRevealedPlayerId = null;
    const res = this.engine.startGame();
    if (!res.ok) this.showToast(res.error, "error");
    else { sound.playCardDeal(); fx.burstSparks(); }
  }

  handleAddCustomResponse() {
    const text = this.$("cr-text").value.trim();
    const emoji = this.$("cr-emoji").value.trim() || "🃏";
    if (!text) { this.showToast("Type a disaster card phrase first!", "error"); return; }
    sound.playClick();
    const card = { text, emoji };
    if (this.role === "host" || this.role === "local") this.engine.addCustomResponse(card);
    else if (this.role === "guest") this.net.sendToHost({ type: "ADD_CUSTOM_RESPONSE", playerId: this.myId, card });
    this.$("cr-text").value = "";
    this.showToast("Custom disaster card added!", "success");
  }

  handleAddCustomPrompt() {
    const text = this.$("cp-text").value.trim();
    if (!text) { this.showToast("Type a prompt setup first!", "error"); return; }
    sound.playClick();
    const prompt = { text };
    if (this.role === "host" || this.role === "local") this.engine.addCustomPrompt(prompt);
    else if (this.role === "guest") this.net.sendToHost({ type: "ADD_CUSTOM_PROMPT", playerId: this.myId, prompt });
    this.$("cp-text").value = "";
    this.showToast("Custom prompt added!", "success");
  }


  // ==================== AI CARD IMPORT / EXPORT ====================

  _allCards() {
    const st = this.viewState || {};
    const prompts = [...MASTER_PROMPTS, ...(st.customPrompts || []), ...(st.importedPrompts || [])];
    const responses = [...MASTER_RESPONSES, ...(st.customResponses || []), ...(st.importedResponses || [])];
    return { prompts, responses };
  }

  async _copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus(); ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch { return false; }
  }

  async handleImportCardsFile(file) {
    this.$("input-import-cards").value = "";
    if (!file) return;
    let data;
    try {
      const text = await file.text();
      const start = text.indexOf("{"), end = text.lastIndexOf("}");
      data = JSON.parse(start >= 0 && end > start ? text.slice(start, end + 1) : text);
    } catch {
      this.showToast("That file is not valid JSON.", "error");
      return;
    }
    const res = this.engine.importCards(data);
    if (!res.ok) { this.showToast(res.error, "error"); return; }
    const p = res.stats.prompts, r = res.stats.responses;
    sound.playRevealPhase();
    this.showToast(
      `Prompts: +${p.added} added, ${p.skipped} duplicates skipped, ${p.invalid} invalid. ` +
      `Cards: +${r.added} added, ${r.skipped} duplicates skipped, ${r.invalid} invalid.`,
      "success"
    );
  }

  async handleExportCards() {
    sound.playClick();
    const { prompts, responses } = this._allCards();
    const data = {
      prompts: prompts.map((x) => ({ text: x.text, pack: x.pack })),
      responses: responses.map((x) => ({ text: x.text, pack: x.pack, emoji: x.emoji || "🃏" }))
    };
    const json = JSON.stringify(data, null, 2);
    let downloaded = false;
    try {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "shit-happens-cards.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      downloaded = true;
    } catch {}
    const copied = await this._copyText(json);
    this.showToast(
      downloaded
        ? `Exported ${prompts.length} prompts & ${responses.length} cards${copied ? " (also copied to clipboard)" : ""}.`
        : copied ? "Cards JSON copied to clipboard." : "Export failed on this device.",
      downloaded || copied ? "success" : "error"
    );
  }

  async handleCopyAiPrompt() {
    sound.playClick();
    const { prompts, responses } = this._allCards();
    const prompt =
`You are writing new cards for "Shit Happens", a fill-in-the-blank party voting game. Each round a prompt card with a blank is shown, every player plays a disaster response card from their hand to fill the blank, and everyone votes for the funniest/worst combination.

Write 30 NEW prompt cards and 60 NEW disaster response cards.

Rules:
- Prompts: one sentence with exactly one blank written as _____ (five underscores), e.g. "Nothing ruins a relaxing weekend faster than _____."
- Responses: short disaster phrases that can fill any blank, usually starting with an "-ing" verb, e.g. "stepping in a mysterious wet spot while wearing fresh socks". No capital letter at the start, no period at the end.
- Tone: funny adult party humor — embarrassing, gross, awkward, cursed everyday disasters. Not explicit, no graphic sexual content, no hate toward protected groups, no real people's names.
- Every card must be original and different from ALL existing cards listed below. Do not repeat or slightly reword any of them.

Reply with ONLY valid JSON in exactly this format, no markdown fences, no explanation:
{"prompts":[{"text":"... _____ ..."}],"responses":[{"text":"...","emoji":"💩"}]}
Give each response one fitting emoji.

EXISTING PROMPTS (do not repeat):
${prompts.map((x) => "- " + x.text).join("\n")}

EXISTING RESPONSE CARDS (do not repeat):
${responses.map((x) => "- " + x.text).join("\n")}`;
    const ok = await this._copyText(prompt);
    this.showToast(ok ? "AI prompt copied! Paste it into any AI, save its JSON reply as a file, then Import cards." : "Copy failed on this device.", ok ? "success" : "error");
  }

  handleClearImported() {
    if (this.role !== "host" && this.role !== "local") { this.showToast("Only the host can clear imported cards.", "error"); return; }
    const st = this.viewState || {};
    const total = (st.importedPromptsCount || 0) + (st.importedResponsesCount || 0);
    if (!total) { this.showToast("No imported cards to clear.", "info"); return; }
    if (!confirm(`Delete all ${total} imported cards from this phone? Built-in and custom cards stay.`)) return;
    sound.playClick();
    this.engine.clearImported();
    this.showToast("Imported cards cleared.", "success");
  }

  _isTapGuarded(ms = 220) {
    const now = performance.now();
    if (now < this._tapGuardUntil) return true;
    this._tapGuardUntil = now + ms;
    return false;
  }

  handleLocalReveal() {
    if (this._isTapGuarded(160)) return;
    sound.playCardDeal();
    if (this.viewState) { this.localRevealedPlayerId = this.viewState.viewerId; this._renderGame(this.viewState); }
  }

  handleSelectHandCard(cardId) {
    sound.playCardFlick();
    this.selectedCardId = this.selectedCardId === cardId ? null : cardId;
    this._renderGame(this.viewState);
  }

  handleLockInCard() {
    if (!this.selectedCardId || !this.viewState || this._isTapGuarded(240)) return;
    sound.playLockIn();
    fx.burstSparks(window.innerWidth / 2, window.innerHeight * 0.5, 22);
    const cardId = this.selectedCardId;
    this.selectedCardId = null;
    if (this.role === "local") { this.localRevealedPlayerId = null; this.engine.submitCard(this.viewState.viewerId, cardId); }
    else if (this.role === "host") this.engine.submitCard(this.myId, cardId);
    else if (this.role === "guest") this.net.sendToHost({ type: "SUBMIT_CARD", playerId: this.myId, cardId });
  }

  handleRerollHand() {
    if (!this.viewState || this.viewState.myRerollsLeft <= 0 || this._isTapGuarded(280)) return;
    sound.playHandDump();
    this.selectedCardId = null;
    if (this.role === "local") this.engine.rerollHand(this.viewState.viewerId);
    else if (this.role === "host") this.engine.rerollHand(this.myId);
    else if (this.role === "guest") this.net.sendToHost({ type: "REROLL_HAND", playerId: this.myId });
  }

  handleVoteSubmission(subId) {
    if (!this.viewState || this.viewState.phase !== "voting" || this._isTapGuarded(240)) return;
    sound.playVote();
    fx.burstSparks(window.innerWidth / 2, window.innerHeight * 0.45, 18);
    if (this.role === "local") { this.localRevealedPlayerId = null; this.engine.submitVote(this.viewState.viewerId, subId); }
    else if (this.role === "host") this.engine.submitVote(this.myId, subId);
    else if (this.role === "guest") this.net.sendToHost({ type: "VOTE", playerId: this.myId, subId });
  }

  handleHostForceAdvance() {
    if ((this.role !== "host" && this.role !== "local") || this._isTapGuarded(260)) return;
    sound.playClick();
    if (this.engine.state.phase === "picking") this.engine.forceFinishPicking();
    else if (this.engine.state.phase === "voting") this.engine.forceFinishVoting();
  }

  handleNextRound() {
    if (this._isTapGuarded(280)) return;
    sound.playCardDeal();
    this.selectedCardId = null; this.localRevealedPlayerId = null;
    if (this.role === "host" || this.role === "local") this.engine.advanceAfterResults();
    else if (this.role === "guest") this.net.sendToHost({ type: "NEXT_ROUND", playerId: this.myId });
  }

  handleSendEmote(emoji) {
    sound.playEmote();
    const senderName = this.myName || "Someone";
    this._spawnFloatingEmote(emoji, senderName);
    const payload = { type: "EMOTE", emoji, senderName, playerId: this.myId };
    if (this.role === "host") this.net.broadcast(payload);
    else if (this.role === "guest") this.net.sendToHost(payload);
  }

  handleSendChat() {
    const input = this.$("input-chat");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    sound.playClick();
    if (this.role === "host" || this.role === "local") {
      this.engine._pushLog(`${this.myName}: ${text.slice(0, 140)}`);
      this.engine._notify();
    } else if (this.role === "guest") {
      this.net.sendToHost({ type: "CHAT", senderName: this.myName, text });
    }
  }

  _spawnFloatingEmote(emoji, senderName) {
    const layer = this.$("emote-layer");
    const el = document.createElement("div");
    el.className = "floating-emote";
    el.style.left = `${14 + Math.random() * 72}%`;
    el.innerHTML = `<span class="fe-icon">${avatarSvg(emoji)}</span><span class="fe-name">${this._esc(senderName)}</span>`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  // ==================== RENDERING ====================

  _applyState(state) {
    this.viewState = state;
    const phaseKey = `${state.roundNumber}-${state.phase}`;
    if (phaseKey !== this.prevPhaseKey) {
      this.prevPhaseKey = phaseKey;
      this.selectedCardId = null;
      if (state.phase === "voting") {
        sound.playRevealPhase();
        fx.shakeScreen(true); fx.impactFlash();
      } else if (state.phase === "results") {
        if (state.roundWinners && state.roundWinners.length > 0) {
          sound.playRoundWin();
          fx.confettiStorm(65); fx.impactFlash("rgba(255,208,0,0.26)");
        } else {
          sound.playFail();
          fx.shakeScreen(false);
        }
      } else if (state.phase === "gameover") {
        sound.playVictory();
        fx.confettiStorm(140); fx.shakeScreen(true); fx.impactFlash("rgba(255,196,0,0.32)");
      }
    }

    if (state.phase === "lobby") { this.showScreen("lobby"); this._renderLobby(state); }
    else if (state.phase === "picking" || state.phase === "voting" || state.phase === "results") { this.showScreen("game"); this._renderGame(state); }
    else if (state.phase === "gameover") { this.showScreen("gameover"); this._renderGameOver(state); }
  }

  _renderLobby(state) {
    const isHostOrLocal = this.role === "host" || this.role === "local";
    const isOfflineHost = this.role === "host";
    this.$("lobby-host-beacon").classList.toggle("hidden", !isOfflineHost);
    this.$("local-add-player-box").classList.toggle("hidden", state.mode !== "local");

    if (isOfflineHost && this.hostInfo) {
      this.$("host-ip-display").textContent = this.hostInfo.ip;
      this.$("host-bt-display").textContent = this.hostInfo.btActive
        ? `Ready (${this.hostInfo.btName} • up to 7 BT slots)`
        : "Bluetooth OFF (Hotspot still active)";
    }

    const list = this.$("lobby-players");
    list.innerHTML = "";
    state.players.forEach((p) => {
      const row = document.createElement("div");
      row.className = "lobby-player-item";
      row.innerHTML = `<div class="lp-left"><span class="lp-avatar">${avatarSvg(p.avatar)}</span><span class="lp-name">${this._esc(p.name)}</span>${p.isHost ? '<span class="badge badge-yellow">HOST</span>' : ""}${p.id === this.myId && state.mode !== "local" ? '<span class="badge badge-dim">YOU</span>' : ""}</div>`;
      if (isHostOrLocal && !p.isHost) {
        const kick = document.createElement("button");
        kick.className = "btn-icon-danger"; kick.textContent = "✕";
        kick.addEventListener("click", () => { if (this.role === "host") this.net.kickPlayer(p.id); this.engine.removePlayer(p.id); });
        row.appendChild(kick);
      }
      list.appendChild(row);
    });
    this.$("lobby-player-count").textContent = `${state.players.length}/12`;

    this.$("setting-handsize").value = String(state.settings.handSize);
    this.$("setting-target").value = String(state.settings.targetScore);
    this.$("setting-timer").value = String(state.settings.roundTimerSec);
    this.$("setting-handsize").disabled = !isHostOrLocal;
    this.$("setting-target").disabled = !isHostOrLocal;
    this.$("setting-timer").disabled = !isHostOrLocal;

    const packsBox = this.$("lobby-packs");
    packsBox.innerHTML = "";
    let totalP = (state.customPromptsCount || 0) + (state.importedPromptsCount || 0);
    let totalR = (state.customResponsesCount || 0) + (state.importedResponsesCount || 0);
    Object.values(PACK_META).forEach((pack) => {
      const enabled = state.settings.enabledPacks.includes(pack.id);
      const pCount = MASTER_PROMPTS.filter((p) => p.pack === pack.id).length;
      const rCount = MASTER_RESPONSES.filter((r) => r.pack === pack.id).length;
      if (enabled) { totalP += pCount; totalR += rCount; }

      const label = document.createElement("label");
      label.className = `pack-chip ${enabled ? "active" : ""} ${!isHostOrLocal ? "readonly" : ""}`;
      label.innerHTML = `<input type="checkbox" ${enabled ? "checked" : ""} ${!isHostOrLocal ? "disabled" : ""} /><span class="pack-emoji">${pack.emoji}</span><div class="pack-info"><div class="pack-name">${pack.name} <span class="pack-count">(${pCount}/${rCount})</span></div><div class="pack-desc">${pack.desc}</div></div>`;
      if (isHostOrLocal) {
        label.querySelector("input").addEventListener("change", (e) => {
          sound.playClick();
          const cur = new Set(state.settings.enabledPacks);
          if (e.target.checked) cur.add(pack.id);
          else if (cur.size > 1) cur.delete(pack.id);
          else { e.target.checked = true; this.showToast("Keep at least one pack enabled!", "error"); return; }
          this.engine.updateSettings({ enabledPacks: Array.from(cur) });
        });
      }
      packsBox.appendChild(label);
    });
    this.$("lobby-deck-count").textContent = `${totalP} prompts • ${totalR} cards`;

    const impCount = this.$("imported-count");
    if (impCount) impCount.textContent = `Imported: ${state.importedPromptsCount || 0} prompts • ${state.importedResponsesCount || 0} cards (saved on this phone, shuffled into every game)`;
    const ccList = this.$("custom-items-list");
    ccList.innerHTML = "";
    (state.customPrompts || []).forEach((p) => {
      const pill = document.createElement("div");
      pill.className = "custom-card-pill";
      pill.innerHTML = `<span>${this._esc(p.text)}</span>`;
      if (isHostOrLocal) {
        const rm = document.createElement("button"); rm.textContent = "✕"; rm.className = "btn-icon-danger";
        rm.addEventListener("click", () => this.engine.removeCustomPrompt(p.id));
        pill.appendChild(rm);
      }
      ccList.appendChild(pill);
    });
    (state.customResponses || []).forEach((c) => {
      const pill = document.createElement("div");
      pill.className = "custom-card-pill";
      pill.innerHTML = `<span>${c.emoji} ${this._esc(c.text)}</span>`;
      if (isHostOrLocal) {
        const rm = document.createElement("button"); rm.textContent = "✕"; rm.className = "btn-icon-danger";
        rm.addEventListener("click", () => this.engine.removeCustomResponse(c.id));
        pill.appendChild(rm);
      }
      ccList.appendChild(pill);
    });

    const startBtn = this.$("btn-start-game");
    const waitMsg = this.$("guest-wait-msg");
    if (isHostOrLocal) {
      startBtn.classList.remove("hidden"); waitMsg.classList.add("hidden");
      startBtn.textContent = `START GAME (${state.players.length} PLAYERS - ${state.settings.handSize} CARDS)`;
    } else {
      startBtn.classList.add("hidden"); waitMsg.classList.remove("hidden");
    }
  }

  _renderGame(state) {
    const viewer = state.players.find((p) => p.id === state.viewerId);

    this.$("game-round").textContent = `R${state.roundNumber}`;
    this.$("game-hand-badge").textContent = `${state.settings.handSize} CARDS`;
    this.$("game-target-info").textContent = state.settings.targetScore ? `TO ${state.settings.targetScore} PTS` : "ENDLESS";
    this._updateTimerDisplay(state.phaseEndsAt, state.phase === "picking" || state.phase === "voting");

    const strip = this.$("players-strip");
    strip.innerHTML = "";
    state.players.forEach((p) => {
      let statusIcon = "";
      if (state.phase === "picking") statusIcon = p.hasSubmitted ? "LOCKED" : "...";
      else if (state.phase === "voting") statusIcon = p.hasVoted ? "VOTED" : "...";
      else if (state.phase === "results") statusIcon = state.roundWinners.includes(p.id) ? "WINNER" : "";

      const chip = document.createElement("div");
      chip.className = `player-chip ${p.id === state.viewerId ? "is-me" : ""} ${state.roundWinners.includes(p.id) && state.phase === "results" ? "is-winner" : ""} ${!p.connected ? "is-offline" : ""}`;
      chip.innerHTML = `<span class="pc-avatar">${avatarSvg(p.avatar)}</span><div class="pc-meta"><div class="pc-name">${this._esc(p.name)}</div><div class="pc-score"><b>${p.score} pts</b> ${statusIcon}</div></div>`;
      strip.appendChild(chip);
    });

    const previewCard =
      state.phase === "picking" && this.selectedCardId
        ? state.myHand.find((c) => c.id === this.selectedCardId)
        : state.phase === "picking" && state.mySubmittedCard
        ? state.mySubmittedCard
        : null;

    this._renderPromptCard(state.currentPrompt, previewCard);

    const humanCount = state.players.filter((p) => !p.isBot).length;
    const needsLocalCurtain =
      this.role === "local" &&
      humanCount > 1 &&
      (state.phase === "picking" || state.phase === "voting") &&
      this.localRevealedPlayerId !== state.viewerId;

    this.$("local-curtain").classList.toggle("hidden", !needsLocalCurtain);
    if (needsLocalCurtain && viewer) {
      this.$("local-curtain-title").textContent = `Pass phone to ${viewer.name}`;
      this.$("local-curtain-sub").textContent = state.phase === "picking"
        ? "Tap below to secretly view your hand."
        : "Tap below to secretly vote for the worst card.";
    }

    const showPicking = state.phase === "picking" && !needsLocalCurtain;
    const showTable = (state.phase === "voting" || state.phase === "results") && !needsLocalCurtain;
    this.$("section-picking").classList.toggle("hidden", !showPicking);
    this.$("section-table").classList.toggle("hidden", !showTable);
    if (state.phase !== "results") this.$("btn-next-round-top").classList.add("hidden");

    const forceBtn = this.$("btn-host-force");
    const showForce = this.role === "host" && ((state.phase === "picking" && state.submissions.length > 0) || state.phase === "voting");
    forceBtn.classList.toggle("hidden", !showForce);
    if (showForce) forceBtn.textContent = state.phase === "picking" ? "REVEAL" : "TALLY";

    const banner = this.$("phase-banner");
    banner.className = "turn-banner";
    if (state.phase === "picking") {
      if (viewer?.hasSubmitted) {
        banner.classList.add("banner-watch");
        banner.innerHTML = "<b>LOCKED IN.</b> Waiting for the squad...";
      } else {
        banner.classList.add("banner-your-turn");
        banner.innerHTML = `<b>PICK YOUR WORST CARD.</b> Tap a card to preview, then lock it in.`;
      }
    } else if (state.phase === "voting") {
      if (state.myVoteSubId) {
        banner.classList.add("banner-watch");
        banner.innerHTML = "<b>VOTE LOCKED.</b> Waiting for remaining votes...";
      } else {
        banner.classList.add("banner-steal");
        banner.innerHTML = `<b>VOTE FOR THE ABSOLUTE WORST.</b>`;
      }
    } else if (state.phase === "results") {
      banner.classList.add("banner-success");
      const winnerNames = state.roundWinners.map((id) => {
        const p = state.players.find((x) => x.id === id);
        return p ? this._esc(p.name) : "";
      }).filter(Boolean).join(" & ");
      banner.innerHTML = winnerNames ? `<b>${winnerNames} WINS ROUND ${state.roundNumber}.</b> (+1 PT)` : "<b>No votes cast.</b>";
    }

    if (showPicking) this._renderPickingHand(state, viewer);
    if (showTable) this._renderTableSubmissions(state);

    const logEl = this.$("game-log-list");
    logEl.innerHTML = "";
    state.log.forEach((entry) => {
      const div = document.createElement("div");
      div.className = "log-item";
      div.innerHTML = `<span class="log-time">${entry.time}</span> ${this._esc(entry.text)}`;
      logEl.appendChild(div);
    });
  }

  _renderPromptCard(prompt, previewCard) {
    const el = this.$("prompt-card");
    if (!prompt) { el.innerHTML = ""; return; }
    const packInfo = PACK_META[prompt.pack] || { name: "Custom", emoji: "📝" };
    const safeText = this._esc(prompt.text);
    const fillHtml = previewCard
      ? `<span class="prompt-fill filled">${previewCard.emoji || ""} ${this._esc(previewCard.text)}</span>`
      : `<span class="prompt-fill empty">_____________</span>`;
    el.innerHTML = `<div class="pc-top"><span class="mc-pack">${packInfo.name.toUpperCase()}</span><span class="badge badge-yellow">FILL THE BLANK</span></div><h2 class="prompt-text">${safeText.replace("_____", fillHtml)}</h2>`;
  }

  _renderPickingHand(state, viewer) {
    const lockedBox = this.$("locked-in-box");
    const handArea = this.$("hand-area");
    const hasSubmitted = Boolean(viewer?.hasSubmitted);
    lockedBox.classList.toggle("hidden", !hasSubmitted);
    handArea.classList.toggle("hidden", hasSubmitted);

    if (hasSubmitted) {
      const card = state.mySubmittedCard;
      if (card) {
        const mi = getCardMiseryMeta(card);
        this.$("locked-card-preview").innerHTML = `<div class="hc-top" style="margin-bottom:8px;"><span class="hc-pack">LOCKED DISASTER</span><span class="mi-badge mi-${mi.tier}">MI <b>${mi.score}</b></span></div><div class="locked-emoji">${card.emoji || "💩"}</div><div class="locked-text">${this._esc(card.text)}</div>`;
      } else {
        this.$("locked-card-preview").innerHTML = "";
      }
      return;
    }

    const rerollBtn = this.$("btn-reroll-hand");
    rerollBtn.disabled = state.myRerollsLeft <= 0;
    rerollBtn.textContent = state.myRerollsLeft > 0 ? `DUMP (${state.myRerollsLeft})` : "USED";

    const lockBtn = this.$("btn-lock-card");
    lockBtn.disabled = !this.selectedCardId;
    lockBtn.textContent = this.selectedCardId ? "LOCK IN CARD" : "TAP A CARD";

    const grid = this.$("hand-grid");
    grid.innerHTML = "";
    state.myHand.forEach((card) => {
      const packInfo = PACK_META[card.pack] || { name: "Custom", emoji: "🃏" };
      const mi = getCardMiseryMeta(card);
      const isSelected = card.id === this.selectedCardId;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `hand-card tier-${mi.tier} ${isSelected ? "selected" : ""}`;
      btn.innerHTML = `<div class="hc-top"><span class="hc-pack">${packInfo.name}</span><span class="mi-badge mi-${mi.tier}" title="Misery Index">MI <b>${mi.score}</b></span></div><div class="hc-body"><span class="hc-emoji" aria-hidden="true">${card.emoji || "💩"}</span><div class="hc-text">${this._esc(card.text)}</div></div><div class="hc-foot"><span>${isSelected ? "READY TO SLAM" : "TAP TO PREVIEW"}</span><span class="hc-corner-dot" aria-hidden="true"></span></div>`;
      btn.addEventListener("click", () => this.handleSelectHandCard(card.id));
      grid.appendChild(btn);
    });
  }

  _renderTableSubmissions(state) {
    const grid = this.$("submissions-grid");
    grid.innerHTML = "";
    const canSelfVote = state.submissions.length < 3;
    const isVoting = state.phase === "voting";
    const isResults = state.phase === "results";

    this.$("table-heading").textContent = isVoting
      ? `ANONYMOUS SUBMISSIONS (${state.submissions.length})`
      : `ROUND ${state.roundNumber} RESULTS`;

    state.submissions.forEach((sub, idx) => {
      const isMyVote = state.myVoteSubId === sub.subId;
      const blockedSelf = isVoting && sub.isMine && !canSelfVote;

      const cardEl = document.createElement("div");
      cardEl.className = `sub-card ${isMyVote ? "voted-by-me" : ""} ${isResults && sub.isWinner ? "sub-winner" : ""} ${sub.isMine && isVoting ? "sub-mine" : ""}`;

      const mi = getCardMiseryMeta(sub.card);
      const miTag = `<span class="mi-badge mi-${mi.tier}" title="Misery Index">MI <b>${mi.score}</b></span>`;
      const topBadge = isResults
        ? `<span class="sub-author">${avatarSvg(sub.authorAvatar)} <b>${this._esc(sub.authorName)}</b></span><span class="sub-top-right">${miTag}<span class="badge ${sub.isWinner ? "badge-yellow" : "badge-dim"}">${sub.voteCount} vote${sub.voteCount === 1 ? "" : "s"}</span></span>`
        : `<span class="badge badge-dim">CARD #${idx + 1}</span><span class="sub-top-right">${miTag}${sub.isMine ? '<span class="badge badge-yellow">YOURS</span>' : '<span class="badge badge-dim">ANONYMOUS</span>'}</span>`;

      let footerHtml = "";
      if (isResults) {
        const voterChips = sub.votes.length
          ? sub.votes.map((v) => `<span class="voter-chip">${avatarSvg(v.avatar)} ${this._esc(v.name)}</span>`).join("")
          : `<span class="no-votes">No votes</span>`;
        footerHtml = `${sub.isWinner ? '<div class="winner-ribbon">WORST MISERY (+1 PT)</div>' : ""}<div class="voters-row">${voterChips}</div>`;
      }

      cardEl.innerHTML = `<div class="sub-top">${topBadge}</div><div class="sub-emoji">${sub.card.emoji || "💩"}</div><div class="sub-text">${this._esc(sub.card.text)}</div>${footerHtml}`;

      if (isVoting) {
        const voteBtn = document.createElement("button");
        voteBtn.type = "button";
        voteBtn.className = isMyVote ? "btn-primary btn-full btn-sm" : "btn-secondary btn-full btn-sm";
        if (blockedSelf) { voteBtn.disabled = true; voteBtn.textContent = "YOUR OWN CARD"; }
        else if (state.myVoteSubId) { voteBtn.disabled = true; voteBtn.textContent = isMyVote ? "YOUR VOTE" : "Locked"; }
        else { voteBtn.textContent = "VOTE AS WORST"; voteBtn.addEventListener("click", () => this.handleVoteSubmission(sub.subId)); }
        cardEl.appendChild(voteBtn);
      }

      grid.appendChild(cardEl);
    });

    const nextBtn = this.$("btn-next-round");
    const nextBtnTop = this.$("btn-next-round-top");
    nextBtn.classList.toggle("hidden", !isResults);
    nextBtnTop.classList.toggle("hidden", !isResults);
    if (isResults) {
      const label = state.winnerIds && state.winnerIds.length > 0 ? "VIEW FINAL PODIUM" : `START ROUND ${state.roundNumber + 1}`;
      nextBtn.textContent = label;
      nextBtnTop.textContent = label;
    }
  }

  _updateTimerDisplay(endsAt, active) {
    const el = this.$("game-timer");
    if (this.timerRAF) cancelAnimationFrame(this.timerRAF);
    if (!active || !endsAt) {
      this._lastTimerTickSec = null;
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    const tick = () => {
      const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      el.textContent = `${rem}s`;
      el.classList.toggle("urgent", rem <= 10);
      if (rem <= 5 && rem > 0 && this._lastTimerTickSec !== rem) {
        this._lastTimerTickSec = rem;
        sound.playTimerTick();
      }
      if (rem > 0 && (this.viewState?.phase === "picking" || this.viewState?.phase === "voting")) this.timerRAF = requestAnimationFrame(tick);
    };
    tick();
  }

  _renderGameOver(state) {
    const winners = state.players.filter((p) => state.winnerIds.includes(p.id));
    const lead = winners[0] || state.players[0];
    this.$("winner-avatar").innerHTML = avatarSvg(lead?.avatar || "💀");
    this.$("winner-name").textContent = winners.length > 1
      ? `${winners.map((w) => w.name).join(" & ")} Tie!`
      : `${lead?.name || "Someone"} Wins!`;
    this.$("winner-sub").textContent = `Ultimate Misery Champion after ${state.roundNumber} rounds.`;

    const board = this.$("gameover-leaderboard");
    board.innerHTML = "";
    const sorted = [...state.players].sort((a, b) => b.score - a.score || b.totalVotes - a.totalVotes);
    sorted.forEach((p, idx) => {
      const row = document.createElement("div");
      row.className = `lb-row ${idx === 0 ? "lb-first" : ""}`;
      row.innerHTML = `<div class="lb-rank">#${idx + 1}</div><div class="lb-player">${avatarSvg(p.avatar)} <b>${this._esc(p.name)}</b></div><div class="lb-stats"><span>${p.score} PTS</span><span>${p.totalVotes} VOTES</span></div>`;
      board.appendChild(row);
    });

    const isHostOrLocal = this.role === "host" || this.role === "local";
    this.$("btn-play-again").classList.toggle("hidden", !isHostOrLocal);
  }

  _esc(str) {
    return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
}

window.addEventListener("DOMContentLoaded", () => { window.app = new AppController(); });
