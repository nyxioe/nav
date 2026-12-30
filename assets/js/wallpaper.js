/**
 * 樱语导航 · 随机动漫壁纸管理
 * - 预加载成功后双层交叉淡入
 * - 当前壁纸源失败时自动按顺序回退到其它 API，最终兜底为纯色背景
 */
import { LIMITS, WALLPAPER_FALLBACK_ORDER, WALLPAPER_SOURCES } from './config.js';

function preloadImage(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => finish(new Error('timeout')), timeoutMs);

    function finish(err) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (err) {
        img.src = '';
        reject(err);
      } else {
        resolve(url);
      }
    }

    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => finish();
    img.onerror = () => finish(new Error('load failed'));
    img.src = url;
  });
}

export class WallpaperManager {
  /**
   * @param {HTMLElement} root #wallpaper
   * @param {{ onStatus?: (text: string) => void, onLoading?: (loading: boolean) => void }} callbacks
   */
  constructor(root, { onStatus, onLoading } = {}) {
    this.root = root;
    this.layers = Array.from(root.querySelectorAll('.wall-layer'));
    this.onStatus = onStatus || (() => {});
    this.onLoading = onLoading || (() => {});
    this.activeSource = 'solid';
    this.requestedSource = 'solid';
    this.currentUrl = '';
    this.token = 0;
    this.loading = false;
    this.clearTimers = [];
  }

  /** 将模糊度（px）写入 CSS 变量 */
  applyBlur(px) {
    document.documentElement.style.setProperty('--wall-blur', `${px}px`);
  }

  /** 将遮罩浓度（0-100）写入 CSS 变量 */
  applyOverlay(percent) {
    document.documentElement.style.setProperty('--overlay-opacity', String(percent / 100));
  }

  setLoading(loading) {
    if (this.loading === loading) return;
    this.loading = loading;
    this.onLoading(loading);
  }

  /**
   * 加载指定壁纸源；失败会自动回退
   * @param {string} sourceKey
   * @returns {Promise<string>} 实际生效的来源（weirain / zhuqiy / picre / solid）
   */
  async load(sourceKey) {
    const token = ++this.token;
    this.requestedSource = sourceKey;
    this.setLoading(true);

    if (sourceKey === 'solid' || !WALLPAPER_SOURCES[sourceKey] || !WALLPAPER_SOURCES[sourceKey].build) {
      this.root.classList.add('is-solid');
      this.activeSource = 'solid';
      this.onStatus('当前：纯色清新背景（零请求 · 已随配色切换）');
      this.setLoading(false);
      return 'solid';
    }

    const candidates = [sourceKey, ...WALLPAPER_FALLBACK_ORDER.filter((k) => k !== sourceKey)];

    for (const key of candidates) {
      if (token !== this.token) return this.activeSource;
      const source = WALLPAPER_SOURCES[key];
      if (!source || !source.build) continue;

      this.onStatus(`正在获取壁纸 · ${source.name} …`);
      const url = source.build(Date.now());
      try {
        await preloadImage(url, LIMITS.wallpaperTimeoutMs);
        if (token !== this.token) return this.activeSource;

        this.root.classList.remove('is-solid');
        this.crossfade(url);
        this.activeSource = key;
        this.currentUrl = url;

        if (key === sourceKey) {
          this.onStatus(`当前壁纸：${source.name} · 已加载`);
        } else {
          this.onStatus(`「${WALLPAPER_SOURCES[sourceKey].name}」暂时不可用，已自动切换到 ${source.name}`);
        }
        this.setLoading(false);
        return key;
      } catch {
        /* 尝试下一个来源 */
      }
    }

    if (token !== this.token) return this.activeSource;

    this.root.classList.add('is-solid');
    this.activeSource = 'solid';
    this.currentUrl = '';
    this.onStatus('壁纸接口暂时都连不上，已回退为纯色清新背景');
    this.setLoading(false);
    return 'solid';
  }

  /** 双层交叉淡入淡出 */
  crossfade(url) {
    const active = this.layers.find((l) => l.classList.contains('is-active'));
    const next = this.layers.find((l) => l !== active) || this.layers[0];

    next.style.backgroundImage = `url("${url}")`;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        next.classList.add('is-active');
        if (active && active !== next) active.classList.remove('is-active');
        // 淡出完成后释放旧图，避免同时占用两张高清壁纸内存
        const timer = setTimeout(() => {
          if (active && active !== next && !active.classList.contains('is-active')) {
            active.style.backgroundImage = '';
          }
        }, 1150);
        this.clearTimers.push(timer);
      });
    });
  }
}
