// SHIT HAPPENS — pooled canvas particles, impact flash, shake, haptics.
// Palette: crimson, hazard yellow, bone, steel. Transform/opacity only in CSS.
const COLORS = ["#D92323", "#FFC400", "#F2EAD8", "#8A8F98", "#7A0E0E"];
const reducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const MAX_PARTICLES = 240;

class FxEngine {
  constructor() {
    this.canvas = null; this.ctx = null; this.particles = []; this.raf = null;
  }
  init() {
    this.canvas = document.getElementById("fx-canvas");
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext("2d");
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }
  resize() {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  haptic(style = "light") {
    if (window.__shMuted) return; // global sound+haptics toggle
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.haptic === "function") {
        // Native bridge knows light/medium/heavy/success/victory; map fail -> heavy double via two calls
        if (style === "fail") {
          window.AndroidBridge.haptic("heavy");
          setTimeout(() => { try { window.AndroidBridge.haptic("heavy"); } catch {} }, 110);
        } else window.AndroidBridge.haptic(style);
      } else if (navigator.vibrate) {
        const patterns = { light: 14, medium: 32, heavy: [0, 55], success: [0, 35, 50, 55], victory: [0, 45, 55, 45, 55, 110], fail: [0, 60, 70, 60] };
        navigator.vibrate(patterns[style] ?? 18);
      }
    } catch {}
  }
  shakeScreen(hard = false) {
    if (reducedMotion()) return;
    const el = document.querySelector(".app-shell");
    if (!el) return;
    const cls = hard ? "fx-shake-hard" : "fx-shake";
    el.classList.remove("fx-shake", "fx-shake-hard");
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), hard ? 460 : 400);
  }
  impactFlash(color = "rgba(217,35,35,0.28)") {
    if (reducedMotion()) return;
    let el = document.getElementById("impact-flash");
    if (!el) {
      el = document.createElement("div");
      el.id = "impact-flash"; el.className = "impact-flash"; el.setAttribute("aria-hidden", "true");
      document.body.appendChild(el);
    }
    el.style.background = `radial-gradient(circle at 50% 45%, transparent 30%, ${color} 100%)`;
    el.classList.remove("flash-on"); void el.offsetWidth; el.classList.add("flash-on");
  }
  _spawn(p) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.splice(0, this.particles.length - MAX_PARTICLES + 1);
    this.particles.push(p);
  }
  burstSparks(x = window.innerWidth / 2, y = window.innerHeight * 0.55, count = 26) {
    if (reducedMotion()) return;
    if (!this.ctx) this.init();
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 3.5 + Math.random() * 8;
      this._spawn({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 2.4,
        size: 2 + Math.random() * 5, color: COLORS[(Math.random() * COLORS.length) | 0],
        life: 1, decay: 0.024 + Math.random() * 0.02, gravity: 0.3,
        shape: Math.random() < 0.55 ? "shard" : "spark",
        rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.5
      });
    }
    this._loop();
  }
  confettiStorm(count = 85) { // debris rain
    if (reducedMotion()) return;
    if (!this.ctx) this.init();
    const w = window.innerWidth;
    for (let i = 0; i < count; i++) {
      this._spawn({
        x: Math.random() * w, y: -20 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 5, vy: 3 + Math.random() * 5.5,
        size: 5 + Math.random() * 7, color: COLORS[(Math.random() * COLORS.length) | 0],
        life: 1, decay: 0.006 + Math.random() * 0.006, gravity: 0.1,
        shape: "shard", rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.3
      });
    }
    this._loop();
  }
  _loop() {
    if (this.raf || !this.ctx) return;
    const step = () => {
      this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx; p.y += p.vy; p.vy += p.gravity; p.vx *= 0.985;
        p.rot += p.vrot; p.life -= p.decay;
        if (p.life <= 0 || p.y > window.innerHeight + 60) { this.particles.splice(i, 1); continue; }
        this.ctx.save();
        this.ctx.globalAlpha = Math.max(0, p.life);
        this.ctx.translate(p.x, p.y); this.ctx.rotate(p.rot);
        this.ctx.fillStyle = p.color;
        if (p.shape === "shard") { // angular debris triangle
          this.ctx.beginPath();
          this.ctx.moveTo(-p.size / 2, p.size / 3); this.ctx.lineTo(p.size / 2, p.size / 4); this.ctx.lineTo(0, -p.size / 2);
          this.ctx.closePath(); this.ctx.fill();
        } else { // spark streak
          this.ctx.fillRect(-p.size, -1, p.size * 2, 2);
        }
        this.ctx.restore();
      }
      if (this.particles.length > 0) this.raf = requestAnimationFrame(step);
      else this.raf = null;
    };
    this.raf = requestAnimationFrame(step);
  }
}

export const fx = new FxEngine();
