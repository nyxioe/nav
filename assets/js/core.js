/**
 * 樱语导航 · 纯函数工具（不依赖 DOM，可在 Node 中单独测试）
 */
import { ENGINES, MONO_COLORS } from './config.js';

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

/** 根据小时数返回时段问候语 */
export function greetingFor(hour) {
  const h = Number(hour);
  if (h < 5) return '夜深了';
  if (h < 8) return '早上好';
  if (h < 12) return '上午好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  if (h < 23) return '晚上好';
  return '夜深了';
}

/** 2026年12月31日 · 星期四 */
export function formatDate(date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 · ${WEEKDAYS[date.getDay()]}`;
}

/** HH:MM:SS */
export function formatTime(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

/** 本地时区名，例如 Asia/Shanghai */
export function timezoneLabel() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'LOCAL TIME';
  } catch {
    return 'LOCAL TIME';
  }
}

/** 根据搜索引擎 id 生成搜索链接 */
export function buildSearchUrl(engineId, query) {
  const engine = ENGINES.find((e) => e.id === engineId) || ENGINES[0];
  return engine.build(encodeURIComponent(String(query).trim()));
}

/**
 * 规范化用户输入的网址：自动补 https://，只允许 http/https，非法返回 null
 */
export function normalizeUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) return null;
  if (value.startsWith('//')) value = `https:${value}`;
  if (!/^[a-z][a-z\d+.-]*:/i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname || !url.hostname.includes('.') && url.hostname !== 'localhost') return null;
    return url.href;
  } catch {
    return null;
  }
}

/** 取站点域名，用于图标服务 */
export function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/** 站点徽标的首字 */
export function firstGlyph(name) {
  const chars = Array.from(String(name || '?').trim());
  const ch = chars[0] || '?';
  return /[a-z]/.test(ch) ? ch.toUpperCase() : ch;
}

/** 由站点名稳定地派生一个徽标颜色 */
export function deriveColor(seed) {
  const text = String(seed || '');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.codePointAt(i)) >>> 0;
  }
  return MONO_COLORS[hash % MONO_COLORS.length];
}

/** 仅接受 #RGB / #RRGGBB / #RRGGBBAA */
export function isHexColor(value) {
  return typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim());
}

/**
 * 校验并净化站点配置（用于 data/sites.json 与导入的 JSON）
 * @returns {{ok: true, config: object} | {ok: false, error: string}}
 */
export function sanitizeConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: '格式不对：顶层应为 JSON 对象' };
  }
  if (!Array.isArray(raw.categories) || raw.categories.length === 0) {
    return { ok: false, error: '缺少 categories 分类数组' };
  }
  if (!Array.isArray(raw.sites)) {
    return { ok: false, error: '缺少 sites 站点数组' };
  }

  const catIds = new Set();
  const categories = [];
  for (const item of raw.categories) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim();
    const name = String(item.name || '').trim();
    if (!id || !name || catIds.has(id)) continue;
    catIds.add(id);
    categories.push({
      id,
      name: name.slice(0, 16),
      icon: typeof item.icon === 'string' && item.icon.trim() ? item.icon.trim().slice(0, 8) : '✨',
      color: isHexColor(item.color) ? item.color.trim() : deriveColor(id),
    });
  }
  if (categories.length === 0) {
    return { ok: false, error: 'categories 里没有有效的分类' };
  }

  const ids = new Set();
  const sites = [];
  for (const item of raw.sites) {
    if (!item || typeof item !== 'object') continue;
    const name = String(item.name || '').trim().slice(0, 40);
    const url = normalizeUrl(item.url);
    if (!name || !url) continue;
    let id = String(item.id || '').trim() || `site-${sites.length + 1}`;
    if (ids.has(id)) id = `${id}-${sites.length + 1}`;
    ids.add(id);
    const category = catIds.has(item.category) ? item.category : categories[0].id;
    const icon = typeof item.icon === 'string' && /^https?:\/\//i.test(item.icon.trim()) ? item.icon.trim() : '';
    const site = {
      id,
      name,
      url,
      category,
      desc: String(item.desc || '').trim().slice(0, 80),
      keywords: String(item.keywords || '').trim().slice(0, 120),
      color: isHexColor(item.color) ? item.color.trim() : deriveColor(name),
    };
    if (icon) site.icon = icon;
    sites.push(site);
  }
  if (sites.length === 0) {
    return { ok: false, error: 'sites 里没有有效的站点（需要 name 和 http(s) 网址）' };
  }

  return {
    ok: true,
    config: {
      version: 1,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 24) : '樱语导航',
      categories,
      sites,
    },
  };
}

/**
 * 按关键词与分类筛选站点
 * @param {object} config 已净化的配置
 * @param {{query?: string, category?: string}} options
 * @returns {{groups: Array<{category: object, sites: object[]}>, total: number, matched: number}}
 */
export function filterSites(config, { query = '', category = 'all' } = {}) {
  const catById = new Map(config.categories.map((c) => [c.id, c]));
  const tokens = String(query).toLowerCase().split(/\s+/).filter(Boolean);

  const visible = config.sites.filter((site) => {
    if (category !== 'all' && site.category !== category) return false;
    if (tokens.length === 0) return true;
    const cat = catById.get(site.category);
    const haystack = [site.name, site.desc, site.keywords, site.url, cat ? cat.name : '']
      .join(' ')
      .toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });

  const groups = [];
  for (const cat of config.categories) {
    if (category !== 'all' && cat.id !== category) continue;
    const list = visible.filter((s) => s.category === cat.id);
    if (list.length > 0) groups.push({ category: cat, sites: list });
  }
  return { groups, total: config.sites.length, matched: visible.length };
}

/** 把 items 按最短列贪心分配，做瀑布流布局（纯函数便于测试） */
export function distributeColumns(groups, columnCount, estimateHeight) {
  const cols = Array.from({ length: columnCount }, () => ({ height: 0, items: [] }));
  for (const group of groups) {
    let target = cols[0];
    for (const col of cols) {
      if (col.height < target.height) target = col;
    }
    target.items.push(group);
    target.height += estimateHeight(group) + 20; // 20 = 列内间距
  }
  return cols.map((c) => c.items);
}
