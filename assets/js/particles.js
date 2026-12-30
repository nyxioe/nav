/**
 * 樱语导航 · 樱花 / 光点飘落（Canvas）
 * 低干扰、低开销；根据当前配色切换花瓣、气泡光点或星屑。
 */
import { PARTICLE_STYLES, THEMES } from './config.js';

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export class ParticleField {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.enabled = false;
    this.style = PARTICLE_STYLES.mint;
    this.petals = [];
    this.raf = 0;
    this.lastTime = 0;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;

    this._onResize = () => this.resize();
    this._onVisibility = () => {
      if (document.hidden) {
        this.stopLoop();
      } else if (this.enabled) {
        this.startLoop();
      }
    };
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibility);
    this.resize();
  }

  /** 切换主题对应的粒子形态与配色 */
  setTheme(themeId) {
    const theme = THEMES.find((t) => t.id === themeId);
    const style = PARTICLE_STYLES[theme ? theme.id : 'mint'] || PARTICLE_STYLES.mint;
    this.style = style;
    if (this.enabled) this.reseed();
  }

  /** 开关飘落特效 */
  setEnabled(on) {
    const next = Boolean(on);
    if (this.enabled === next) return;
    this.enabled = next;
    if (next) {
      this.reseed();
      this.startLoop();
    } else {
      this.stopLoop();
      this.clear();
    }
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.reseed();
  }

  targetCount() {
    const area = this.w * this.h;
    return Math.max(12, Math.min(34, Math.round(area / 54000)));
  }

  makeParticle(initial) {
    const kind = this.style.kind;
    const base = {
      x: rand(-20, this.w + 20),
      y: initial ? rand(-20, this.h) : rand(-40, -10),
      color: pick(this.style.colors),
      phase: rand(0, Math.PI * 2),
      swayFreq: rand(0.35, 0.9),
      swayAmp: kind === 'petal' ? rand(14, 42) : rand(6, 20),
      rot: rand(0, Math.PI * 2),
      rotSpeed: kind === 'petal' ? rand(-0.9, 0.9) : 0,
      alphaBase: kind === 'petal' ? rand(0.35, 0.72) : rand(0.3, 0.8),
      twinkleFreq: rand(0.8, 2.2),
    };
    if (kind === 'petal') {
      base.size = rand(4.5, 10.5);
      base.vy = rand(16, 36);
      base.vx = rand(-6, 6);
      base.shape = Math.random() < 0.55 ? 'petal' : 'round';
    } else if (kind === 'spark') {
      base.size = rand(1.2, 3);
      base.vy = rand(8, 20);
      base.vx = rand(-4, 4);
      base.glow = rand(3, 5.5);
    } else {
      base.size = rand(0.8, 2.2);
      base.vy = rand(3, 11);
      base.vx = rand(-3, 3);
      base.glow = rand(3, 6);
    }
    return base;
  }

  reseed() {
    if (!this.w || !this.h) return;
    const count = this.targetCount();
    const list = [];
    for (let i = 0; i < count; i += 1) list.push(this.makeParticle(true));
    this.petals = list;
  }

  clear() {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.w, this.h);
  }

  startLoop() {
    if (this.raf) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.enabled) {
        this.raf = 0;
        return;
      }
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      this.draw(now / 1000, dt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  draw(t, dt) {
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.clearRect(0, 0, w, h);

    const kind = this.style.kind;
    for (const p of this.petals) {
      p.y += p.vy * dt;
      p.x += (p.vx + Math.sin(t * p.swayFreq + p.phase) * p.swayAmp * 0.35) * dt;
      if (p.rotSpeed) p.rot += p.rotSpeed * dt;

      if (p.y > h + 24) {
        p.y = rand(-60, -15);
        p.x = rand(-20, w + 20);
      }
      if (p.x < -40) p.x = w + 30;
      if (p.x > w + 40) p.x = -30;

      const sway = Math.sin(t * p.swayFreq + p.phase) * p.swayAmp * 0.4;
      const x = p.x + sway;
      const alpha =
        kind === 'petal'
          ? p.alphaBase
          : p.alphaBase * (0.62 + 0.38 * Math.sin(t * p.twinkleFreq + p.phase));

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = p.color;

      if (kind === 'petal') {
        ctx.translate(x, p.y);
        ctx.rotate(p.rot + Math.sin(t * p.swayFreq + p.phase) * 0.35);
        const s = p.size;
        ctx.beginPath();
        if (p.shape === 'petal') {
          ctx.moveTo(0, -s);
          ctx.bezierCurveTo(s * 0.95, -s * 0.85, s * 0.95, s * 0.35, 0, s);
          ctx.bezierCurveTo(-s * 0.95, s * 0.35, -s * 0.95, -s * 0.85, 0, -s);
        } else {
          ctx.ellipse(0, 0, s * 0.85, s * 0.5, 0, 0, Math.PI * 2);
        }
        ctx.fill();
      } else {
        // 光点 / 星屑：柔和光晕 + 亮芯
        const r = p.size * p.glow;
        const grad = ctx.createRadialGradient(x, p.y, 0, x, p.y, r);
        grad.addColorStop(0, p.color);
        grad.addColorStop(0.35, p.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha *= 0.55;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 1.15));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
