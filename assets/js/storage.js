/**
 * 樱语导航 · 本地偏好读写（localStorage）
 */
import { DEFAULT_PREFS, STORAGE_KEY } from './config.js';

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/**
 * 读取并修正本地存储里的偏好与站点覆盖
 * @returns {{ prefs: object, sitesConfig: object|null, stored: boolean, prefersReducedMotion: boolean }}
 */
export function loadPrefs() {
  const prefs = { ...DEFAULT_PREFS };
  let sitesConfig = null;
  let stored = false;
  let prefersReducedMotion = false;

  try {
    prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    prefersReducedMotion = false;
  }

  try {
    const rawText = localStorage.getItem(STORAGE_KEY);
    if (rawText) {
      stored = true;
      const raw = JSON.parse(rawText);
      if (raw && typeof raw === 'object') {
        if (typeof raw.theme === 'string') prefs.theme = raw.theme;
        if (typeof raw.source === 'string') prefs.source = raw.source;
        if (typeof raw.engine === 'string') prefs.engine = raw.engine;
        prefs.blur = clampNumber(raw.blur, 0, 16, prefs.blur);
        prefs.overlay = clampNumber(raw.overlay, 0, 80, prefs.overlay);
        if (typeof raw.particles === 'boolean') prefs.particles = raw.particles;
        if (raw.sitesConfig && typeof raw.sitesConfig === 'object') sitesConfig = raw.sitesConfig;
      }
    }
  } catch {
    /* 存储损坏或被禁用时直接使用默认值 */
  }
  return { prefs, sitesConfig, stored, prefersReducedMotion };
}

/** 保存全部状态；返回是否成功（无痕模式 / 配额满时可能失败） */
export function saveState(prefs, sitesConfig) {
  try {
    const payload = { ...prefs };
    if (sitesConfig) payload.sitesConfig = sitesConfig;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/** 清空全部本地数据（保留给控制台 / 调试使用） */
export function clearState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
