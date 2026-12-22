// ============================================================================
// SHIT HAPPENS OFFLINE — CANVAS PARTICLE FX & NATIVE ANDROID HAPTICS ENGINE
// ============================================================================

// Print palette: hazard yellow, stamp red, felt green, ink, paper
const COLORS = ["#FFC400", "#CF3527", "#2E7D4F", "#20180E", "#FBF4E2", "#D9A400"];
const reducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

class FxEngine {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.particles = [];
    this.raf = null;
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
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.haptic === "function") {
        window.AndroidBridge.haptic(style);
      } else if (navigator.vibrate) {
        navigator.vibrate(style === "heavy" ? 50 : 20);
      }
    } catch {}
  }

  shakeScreen() {
    if (reducedMotion()) return;
    const el = document.querySelector(".app-shell");
    if (!el) return;
    el.classList.remove("fx-shake");
    void el.offsetWidth;
    el.classList.add("fx-shake");
    setTimeout(() => el.classList.remove("fx-shake"), 420);
  }

  burstSparks(x = window.innerWidth / 2, y = window.innerHeight * 0.55, count = 26) {
    if (reducedMotion()) return;
    if (!this.ctx) this.init();
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 3 + Math.random() * 6.5;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.2,
        size: 3 + Math.random() * 4,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        life: 1,
        decay: 0.022 + Math.random() * 0.018,
        gravity: 0.22,
        shape: "circle",
        rot: 0,
        vrot: 0
      });
    }
    this._loop();
  }

  confettiStorm(count = 85) {
    if (reducedMotion()) return;
    if (!this.ctx) this.init();
    const w = window.innerWidth;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * w,
        y: -20 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 5,
        vy: 2.8 + Math.random() * 5.2,
        size: 6 + Math.random() * 6,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        life: 1,
        decay: 0.006 + Math.random() * 0.006,
        gravity: 0.09,
        shape: "rect",
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25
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
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.rot += p.vrot;
        p.life -= p.decay;
        if (p.life <= 0 || p.y > window.innerHeight + 60) {
          this.particles.splice(i, 1);
          continue;
        }
        this.ctx.save();
        this.ctx.globalAlpha = Math.max(0, p.life);
        this.ctx.translate(p.x, p.y);
        this.ctx.rotate(p.rot);
        this.ctx.fillStyle = p.color;
        if (p.shape === "rect") {
          this.ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        } else {
          this.ctx.beginPath();
          this.ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          this.ctx.fill();
        }
        this.ctx.restore();
      }
      if (this.particles.length > 0) {
        this.raf = requestAnimationFrame(step);
      } else {
        this.raf = null;
      }
    };
    this.raf = requestAnimationFrame(step);
  }
}

export const fx = new FxEngine();
