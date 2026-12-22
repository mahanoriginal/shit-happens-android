import { MASTER_PROMPTS, MASTER_RESPONSES, PACK_META, shuffleArray } from "./cards.js";

const IMPORTED_KEY = "sh_imported_cards_v1";

export function normalizeCardText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/_+/g, " blank ")
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function loadImported() {
  try {
    const raw = JSON.parse(localStorage.getItem(IMPORTED_KEY) || "{}");
    return {
      prompts: Array.isArray(raw.prompts) ? raw.prompts.filter((x) => x && x.text) : [],
      responses: Array.isArray(raw.responses) ? raw.responses.filter((x) => x && x.text) : []
    };
  } catch { return { prompts: [], responses: [] }; }
}

export const DEFAULT_SETTINGS = {
  handSize: 3,
  targetScore: 5,
  roundTimerSec: 0,
  enabledPacks: Object.keys(PACK_META)
};

export class GameEngine {
  constructor(onStateChange) {
    this.onStateChange = onStateChange;
    this.timerInterval = null;
    this.state = this._createInitialState();
  }

  _createInitialState() {
    return {
      mode: "offline",
      roomCode: "",
      phase: "lobby",
      hostId: null,
      settings: { ...DEFAULT_SETTINGS, enabledPacks: [...DEFAULT_SETTINGS.enabledPacks] },
      customPrompts: [],
      customResponses: [],
      importedPrompts: loadImported().prompts,
      importedResponses: loadImported().responses,
      players: [],
      promptDeck: [],
      responseDeck: [],
      roundNumber: 0,
      currentPrompt: null,
      submissions: [],
      votes: {},
      roundWinners: [],
      winnerIds: [],
      phaseEndsAt: null,
      log: []
    };
  }

  initRoom({ mode, roomCode, hostPlayer }) {
    this._stopTimer();
    this.state = this._createInitialState();
    this.state.mode = mode;
    this.state.roomCode = roomCode;
    this.state.hostId = hostPlayer.id;
    this.addPlayer({ ...hostPlayer, isHost: true, isBot: false });
  }

  resetToLobby(keepPlayers = true) {
    this._stopTimer();
    const prevPlayers = keepPlayers
      ? this.state.players.map((p) => ({ ...p, score: 0, totalVotes: 0, rerollsLeft: 1, hand: [] }))
      : [];
    const { mode, roomCode, hostId, settings, customPrompts, customResponses, importedPrompts, importedResponses } = this.state;
    this.state = this._createInitialState();
    this.state.mode = mode;
    this.state.roomCode = roomCode;
    this.state.hostId = hostId;
    this.state.settings = settings;
    this.state.customPrompts = customPrompts;
    this.state.customResponses = customResponses;
    this.state.importedPrompts = importedPrompts;
    this.state.importedResponses = importedResponses;
    this.state.players = prevPlayers;
    this._notify();
  }

  addPlayer({ id, name, avatar, isHost = false, isBot = false }) {
    const existing = this.state.players.find((p) => p.id === id);
    if (existing) {
      existing.connected = true;
      existing.name = name || existing.name;
      existing.avatar = avatar || existing.avatar;
      this._pushLog(`${existing.avatar} ${existing.name} reconnected.`);
      this._notify();
      return { ok: true, rejoined: true };
    }
    if (this.state.phase !== "lobby") return { ok: false, error: "Game is already in progress. Ask the host to return to lobby." };
    if (this.state.players.length >= 12) return { ok: false, error: "Room is full (max 12 players)." };
    const cleanName = (name || "Player").trim().slice(0, 18) || "Player";
    this.state.players.push({
      id, name: cleanName, avatar: avatar || (isBot ? "🤖" : "💩"),
      isHost, isBot, connected: true,
      score: 0, totalVotes: 0, rerollsLeft: 1, hand: []
    });
    this._pushLog(`${avatar || (isBot ? "🤖" : "💩")} ${cleanName} joined the room.`);
    this._notify();
    return { ok: true, rejoined: false };
  }

  markDisconnected(playerId) {
    const p = this.state.players.find((x) => x.id === playerId);
    if (!p) return;
    if (this.state.phase === "lobby") { this.removePlayer(playerId); return; }
    p.connected = false;
    this._pushLog(`⚠️ ${p.name} disconnected (can rejoin anytime).`);
    this._checkPhaseAutoAdvance();
    this._notify();
  }

  removePlayer(playerId) {
    const idx = this.state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const removed = this.state.players[idx];
    this.state.players.splice(idx, 1);
    this._pushLog(`🚪 ${removed.name} left the room.`);
    this._checkPhaseAutoAdvance();
    this._notify();
  }

  updateSettings(partial) {
    if (this.state.phase !== "lobby") return;
    this.state.settings = { ...this.state.settings, ...partial };
    this._notify();
  }

  addCustomPrompt({ text }) {
    let clean = (text || "").trim().slice(0, 180);
    if (!clean) return { ok: false, error: "Prompt cannot be empty." };
    if (!clean.includes("_____")) clean = clean.replace(/[.!?]*$/, "") + " _____.";
    const prompt = { id: "cp_" + Date.now() + "_" + Math.floor(Math.random() * 999), pack: "custom", text: clean };
    this.state.customPrompts.push(prompt);
    this._pushLog(`📝 Custom prompt added (${this.state.customPrompts.length} total).`);
    this._notify();
    return { ok: true, prompt };
  }

  removeCustomPrompt(id) {
    this.state.customPrompts = this.state.customPrompts.filter((p) => p.id !== id);
    this._notify();
  }

  addCustomResponse({ text, emoji = "🃏" }) {
    const clean = (text || "").trim().slice(0, 150);
    if (!clean) return { ok: false, error: "Card text cannot be empty." };
    const card = { id: "cr_" + Date.now() + "_" + Math.floor(Math.random() * 999), pack: "custom", emoji: (emoji || "🃏").trim().slice(0, 4), text: clean };
    this.state.customResponses.push(card);
    this._pushLog(`🃏 Custom disaster card added (${this.state.customResponses.length} total).`);
    this._notify();
    return { ok: true, card };
  }

  removeCustomResponse(id) {
    this.state.customResponses = this.state.customResponses.filter((c) => c.id !== id);
    this._notify();
  }

  _saveImported() {
    try {
      localStorage.setItem(IMPORTED_KEY, JSON.stringify({
        prompts: this.state.importedPrompts,
        responses: this.state.importedResponses
      }));
    } catch {}
  }

  importCards(data) {
    const stats = {
      prompts: { added: 0, skipped: 0, invalid: 0 },
      responses: { added: 0, skipped: 0, invalid: 0 }
    };
    if (!data || typeof data !== "object") return { ok: false, error: "File is not valid card JSON.", stats };
    const rawPrompts = Array.isArray(data.prompts) ? data.prompts : [];
    const rawResponses = Array.isArray(data.responses) ? data.responses
      : Array.isArray(data.cards) ? data.cards : [];
    if (!rawPrompts.length && !rawResponses.length) {
      return { ok: false, error: "No prompts or responses found in file.", stats };
    }
    const seenP = new Set([...MASTER_PROMPTS, ...this.state.customPrompts, ...this.state.importedPrompts].map((x) => normalizeCardText(x.text)));
    const seenR = new Set([...MASTER_RESPONSES, ...this.state.customResponses, ...this.state.importedResponses].map((x) => normalizeCardText(x.text)));
    const stamp = Date.now();
    rawPrompts.forEach((item, i) => {
      let text = typeof item === "string" ? item : item && item.text;
      if (typeof text !== "string" || !text.trim()) { stats.prompts.invalid++; return; }
      text = text.trim().slice(0, 180);
      if (!/_{3,}/.test(text)) text = text.replace(/[.!?]*$/, "") + " _____.";
      const key = normalizeCardText(text);
      if (!key || seenP.has(key)) { stats.prompts.skipped++; return; }
      seenP.add(key);
      const pack = item && PACK_META[item.pack] ? item.pack : "custom";
      this.state.importedPrompts.push({ id: `imp_p_${stamp}_${i}`, pack, text });
      stats.prompts.added++;
    });
    rawResponses.forEach((item, i) => {
      let text = typeof item === "string" ? item : item && item.text;
      if (typeof text !== "string" || !text.trim()) { stats.responses.invalid++; return; }
      text = text.trim().slice(0, 150);
      const key = normalizeCardText(text);
      if (!key || seenR.has(key)) { stats.responses.skipped++; return; }
      seenR.add(key);
      const pack = item && PACK_META[item.pack] ? item.pack : "custom";
      const emoji = item && typeof item.emoji === "string" && item.emoji.trim()
        ? item.emoji.trim().slice(0, 4) : "🃏";
      this.state.importedResponses.push({ id: `imp_r_${stamp}_${i}`, pack, emoji, text });
      stats.responses.added++;
    });
    this._saveImported();
    this._pushLog(`📥 Imported ${stats.prompts.added} prompts & ${stats.responses.added} cards.`);
    this._notify();
    return { ok: true, stats };
  }

  clearImported() {
    const count = this.state.importedPrompts.length + this.state.importedResponses.length;
    this.state.importedPrompts = [];
    this.state.importedResponses = [];
    this._saveImported();
    this._notify();
    return count;
  }

  getActivePools() {
    const enabled = new Set(this.state.settings.enabledPacks);
    return {
      prompts: [...MASTER_PROMPTS.filter((p) => enabled.has(p.pack)), ...this.state.customPrompts, ...this.state.importedPrompts],
      responses: [...MASTER_RESPONSES.filter((r) => enabled.has(r.pack)), ...this.state.customResponses, ...this.state.importedResponses]
    };
  }

  startGame() {
    if (this.state.players.length < 2) return { ok: false, error: "Need at least 2 players (or add a Bot) to play!" };
    const { prompts, responses } = this.getActivePools();
    const handSize = Number(this.state.settings.handSize) || 3;
    const minCards = this.state.players.length * handSize + 10;
    if (responses.length < minCards) return { ok: false, error: `Enable more packs or lower hand size! Need at least ${minCards} cards.` };
    if (prompts.length < 5) return { ok: false, error: "Enable more packs to get enough prompts." };

    this.state.promptDeck = shuffleArray(prompts);
    this.state.responseDeck = shuffleArray(responses);
    this.state.roundNumber = 0;
    this.state.winnerIds = [];
    this.state.log = [];

    this.state.players.forEach((p) => {
      p.score = 0; p.totalVotes = 0; p.rerollsLeft = 1;
      p.hand = this._drawResponses(handSize);
    });

    this._pushLog(`🔥 Match started! ${prompts.length} prompts & ${responses.length} cards loaded.`);
    this._startNextRound();
    return { ok: true };
  }

  _drawResponses(count) {
    const drawn = [];
    for (let i = 0; i < count; i++) {
      if (this.state.responseDeck.length === 0) {
        const inHands = new Set();
        this.state.players.forEach((p) => p.hand.forEach((c) => inHands.add(c.id)));
        const { responses } = this.getActivePools();
        this.state.responseDeck = shuffleArray(responses.filter((c) => !inHands.has(c.id)));
        if (this.state.responseDeck.length === 0) break;
        this._pushLog("♻️ Disaster deck reshuffled!");
      }
      drawn.push(this.state.responseDeck.shift());
    }
    return drawn;
  }

  _drawPrompt() {
    if (this.state.promptDeck.length === 0) {
      const { prompts } = this.getActivePools();
      this.state.promptDeck = shuffleArray(prompts);
      this._pushLog("♻️ Prompt deck reshuffled!");
    }
    return this.state.promptDeck.shift();
  }

  _startNextRound() {
    this._stopTimer();
    const handSize = Number(this.state.settings.handSize) || 3;
    this.state.players.forEach((p) => {
      const needed = Math.max(0, handSize - p.hand.length);
      if (needed > 0) p.hand.push(...this._drawResponses(needed));
    });
    this.state.roundNumber += 1;
    this.state.currentPrompt = this._drawPrompt();
    this.state.submissions = [];
    this.state.votes = {};
    this.state.roundWinners = [];
    this.state.phase = "picking";

    // Auto-submit for any Bot players
    this.state.players.forEach((p) => {
      if (p.isBot && p.hand.length > 0) {
        const pickIdx = Math.floor(Math.random() * p.hand.length);
        const [card] = p.hand.splice(pickIdx, 1);
        this.state.submissions.push({
          subId: "sub_" + Math.random().toString(36).slice(2, 9),
          playerId: p.id,
          card
        });
      }
    });

    this._startPhaseTimer();
    this._checkPhaseAutoAdvance();
    this._notify();
  }

  rerollHand(playerId) {
    if (this.state.phase !== "picking") return;
    const p = this.state.players.find((x) => x.id === playerId);
    if (!p || p.rerollsLeft <= 0) return;
    if (this.state.submissions.some((s) => s.playerId === playerId)) return;
    const handSize = Number(this.state.settings.handSize) || 3;
    this.state.responseDeck.push(...p.hand);
    this.state.responseDeck = shuffleArray(this.state.responseDeck);
    p.hand = this._drawResponses(handSize);
    p.rerollsLeft -= 1;
    this._pushLog(`🔄 ${p.avatar} ${p.name} dumped their hand for fresh cards!`);
    this._notify();
  }

  submitCard(playerId, cardId) {
    if (this.state.phase !== "picking") return;
    const p = this.state.players.find((x) => x.id === playerId);
    if (!p || this.state.submissions.some((s) => s.playerId === playerId)) return;
    const idx = p.hand.findIndex((c) => c.id === cardId);
    if (idx === -1) return;
    const [card] = p.hand.splice(idx, 1);
    this.state.submissions.push({ subId: "sub_" + Math.random().toString(36).slice(2, 9), playerId: p.id, card });
    this._checkPhaseAutoAdvance();
    this._notify();
  }

  forceFinishPicking() {
    if (this.state.phase !== "picking" || this.state.submissions.length === 0) return;
    this._enterVotingPhase();
    this._notify();
  }

  _enterVotingPhase() {
    this._stopTimer();
    this.state.submissions = shuffleArray(this.state.submissions);
    this.state.votes = {};
    this.state.phase = "voting";

    // Auto-vote for any Bot players
    this.state.players.forEach((p) => {
      if (p.isBot) {
        const eligible = this.state.submissions.filter(
          (s) => this.state.submissions.length < 3 || s.playerId !== p.id
        );
        if (eligible.length > 0) {
          const chosen = eligible[Math.floor(Math.random() * eligible.length)];
          this.state.votes[p.id] = chosen.subId;
        }
      }
    });

    this._pushLog("🗳️ All cards in! Time to vote on the absolute worst shit.");
    this._startPhaseTimer();
    this._checkPhaseAutoAdvance();
  }

  submitVote(voterId, subId) {
    if (this.state.phase !== "voting") return;
    const voter = this.state.players.find((x) => x.id === voterId);
    const targetSub = this.state.submissions.find((s) => s.subId === subId);
    if (!voter || !targetSub) return;
    if (this.state.submissions.length >= 3 && targetSub.playerId === voterId) return;
    this.state.votes[voterId] = subId;
    this._checkPhaseAutoAdvance();
    this._notify();
  }

  forceFinishVoting() {
    if (this.state.phase !== "voting") return;
    this._tallyAndRevealResults();
    this._notify();
  }

  _tallyAndRevealResults() {
    this._stopTimer();
    const counts = {};
    this.state.submissions.forEach((s) => { counts[s.subId] = 0; });
    Object.values(this.state.votes).forEach((subId) => { if (counts[subId] !== undefined) counts[subId] += 1; });

    let maxVotes = 0;
    Object.values(counts).forEach((c) => { if (c > maxVotes) maxVotes = c; });

    const winners = [];
    this.state.submissions.forEach((s) => {
      const v = counts[s.subId] || 0;
      const author = this.state.players.find((p) => p.id === s.playerId);
      if (author) author.totalVotes += v;
      if (maxVotes > 0 && v === maxVotes) {
        winners.push(s.playerId);
        if (author) author.score += 1;
      }
    });

    this.state.roundWinners = winners;
    this.state.phase = "results";

    if (winners.length > 0) {
      const names = winners.map((id) => {
        const p = this.state.players.find((x) => x.id === id);
        return p ? `${p.avatar} ${p.name}` : "Someone";
      }).join(" & ");
      this._pushLog(`🏆 Round ${this.state.roundNumber} won by ${names} (${maxVotes} vote${maxVotes === 1 ? "" : "s"})!`);
    } else {
      this._pushLog(`🤷 Round ${this.state.roundNumber} ended with no votes cast.`);
    }

    const target = Number(this.state.settings.targetScore) || 0;
    if (target > 0) {
      const matchWinners = this.state.players.filter((p) => p.score >= target).map((p) => p.id);
      if (matchWinners.length > 0) this.state.winnerIds = matchWinners;
    }
  }

  advanceAfterResults() {
    if (this.state.phase !== "results") return;
    if (this.state.winnerIds.length > 0) {
      this.state.phase = "gameover";
      const champNames = this.state.winnerIds.map((id) => this.state.players.find((p) => p.id === id)?.name || "Player").join(" & ");
      this._pushLog(`👑 GAME OVER! ${champNames} won the Misery Crown!`);
      this._notify();
      return;
    }
    this._startNextRound();
  }

  _checkPhaseAutoAdvance() {
    const activePlayers = this.state.players.filter((p) => p.connected);
    if (activePlayers.length === 0) return;
    if (this.state.phase === "picking") {
      const submittedIds = new Set(this.state.submissions.map((s) => s.playerId));
      if (activePlayers.every((p) => submittedIds.has(p.id)) && this.state.submissions.length > 0) this._enterVotingPhase();
    } else if (this.state.phase === "voting") {
      if (activePlayers.every((p) => Boolean(this.state.votes[p.id]))) this._tallyAndRevealResults();
    }
  }

  _startPhaseTimer() {
    this._stopTimer();
    const sec = Number(this.state.settings.roundTimerSec) || 0;
    if (sec <= 0) { this.state.phaseEndsAt = null; return; }
    this.state.phaseEndsAt = Date.now() + sec * 1000;
    this.timerInterval = setInterval(() => {
      if (!this.state.phaseEndsAt) { this._stopTimer(); return; }
      if (Date.now() >= this.state.phaseEndsAt) {
        if (this.state.phase === "picking") {
          const submittedIds = new Set(this.state.submissions.map((s) => s.playerId));
          this.state.players.forEach((p) => {
            if (p.connected && !submittedIds.has(p.id) && p.hand.length > 0) {
              this.submitCard(p.id, p.hand[Math.floor(Math.random() * p.hand.length)].id);
            }
          });
          if (this.state.phase === "picking") { this._enterVotingPhase(); this._notify(); }
        } else if (this.state.phase === "voting") {
          this._tallyAndRevealResults(); this._notify();
        }
      }
    }, 500);
  }

  _stopTimer() {
    if (this.timerInterval) { clearInterval(this.timerInterval); this.timerInterval = null; }
  }

  _pushLog(text) {
    this.state.log.unshift({
      id: Date.now() + Math.random(),
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      text
    });
    if (this.state.log.length > 45) this.state.log.pop();
  }

  getStateForPlayer(viewerId) {
    const s = this.state;
    const submittedSet = new Set(s.submissions.map((sub) => sub.playerId));
    const viewer = s.players.find((p) => p.id === viewerId);

    const safePlayers = s.players.map((p) => ({
      id: p.id, name: p.name, avatar: p.avatar, isHost: p.isHost, isBot: Boolean(p.isBot), connected: p.connected,
      score: p.score, totalVotes: p.totalVotes, handCount: p.hand.length,
      hasSubmitted: submittedSet.has(p.id), hasVoted: Boolean(s.votes[p.id])
    }));

    let safeSubmissions = [];
    if (s.phase === "voting") {
      safeSubmissions = s.submissions.map((sub) => ({
        subId: sub.subId, card: sub.card, isMine: sub.playerId === viewerId,
        authorId: null, authorName: null, authorAvatar: null, votes: [], voteCount: 0, isWinner: false
      }));
    } else if (s.phase === "results") {
      safeSubmissions = s.submissions.map((sub) => {
        const author = s.players.find((p) => p.id === sub.playerId);
        const voters = Object.entries(s.votes)
          .filter(([, votedSubId]) => votedSubId === sub.subId)
          .map(([vId]) => {
            const vp = s.players.find((p) => p.id === vId);
            return vp ? { id: vp.id, name: vp.name, avatar: vp.avatar } : null;
          }).filter(Boolean);
        return {
          subId: sub.subId, card: sub.card, isMine: sub.playerId === viewerId,
          authorId: sub.playerId, authorName: author?.name || "Unknown", authorAvatar: author?.avatar || "💩",
          votes: voters, voteCount: voters.length, isWinner: s.roundWinners.includes(sub.playerId)
        };
      });
      safeSubmissions.sort((a, b) => b.voteCount - a.voteCount);
    }

    const mySub = s.submissions.find((sub) => sub.playerId === viewerId);

    return {
      viewerId, mode: s.mode, roomCode: s.roomCode, phase: s.phase, hostId: s.hostId, settings: s.settings,
      customPrompts: s.phase === "lobby" ? s.customPrompts : [],
      customResponses: s.phase === "lobby" ? s.customResponses : [],
      customPromptsCount: s.customPrompts.length,
      customResponsesCount: s.customResponses.length,
      importedPrompts: s.phase === "lobby" ? s.importedPrompts : [],
      importedResponses: s.phase === "lobby" ? s.importedResponses : [],
      importedPromptsCount: s.importedPrompts.length,
      importedResponsesCount: s.importedResponses.length,
      players: safePlayers, roundNumber: s.roundNumber, currentPrompt: s.currentPrompt,
      myHand: viewer ? viewer.hand : [], myRerollsLeft: viewer ? viewer.rerollsLeft : 0,
      mySubmittedCard: mySub ? mySub.card : null, myVoteSubId: s.votes[viewerId] || null,
      submissions: safeSubmissions, roundWinners: s.roundWinners, winnerIds: s.winnerIds,
      phaseEndsAt: s.phaseEndsAt, log: s.log
    };
  }

  _notify() { if (typeof this.onStateChange === "function") this.onStateChange(); }
}
