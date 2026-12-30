/**
 * 樱语导航 · 应用主逻辑
 */
import {
  DEFAULT_PREFS,
  ENGINES,
  FAVICON_PROVIDERS,
  LIMITS,
  THEMES,
  USER_NAME,
  WALLPAPER_SOURCES,
} from './config.js';
import {
  buildSearchUrl,
  deriveColor,
  distributeColumns,
  filterSites,
  firstGlyph,
  formatDate,
  formatTime,
  greetingFor,
  hostOf,
  normalizeUrl,
  sanitizeConfig,
  timezoneLabel,
} from './core.js';
import { loadPrefs, saveState } from './storage.js';
import { WallpaperManager } from './wallpaper.js';
import { ParticleField } from './particles.js';

/* ---------- 小工具 ---------- */
const $ = (sel, root = document) => root.querySelector(sel);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function hexToRgb(hex) {
  let h = String(hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length === 8) h = h.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

/** percent 为负时变暗，为正时变亮 */
function shadeHex(hex, percent) {
  const rgb = hexToRgb(hex) || { r: 63, g: 169, b: 140 };
  const target = percent < 0 ? 0 : 255;
  const p = Math.abs(percent) / 100;
  const mix = (v) => Math.round((target - v) * p + v);
  return `rgb(${mix(rgb.r)}, ${mix(rgb.g)}, ${mix(rgb.b)})`;
}

function monoGradient(hex) {
  const c = hexToRgb(hex) ? hex : '#3FA98C';
  return `linear-gradient(140deg, ${c} 0%, ${shadeHex(c, -26)} 100%)`;
}

/* ---------- DOM 引用 ---------- */
const dom = {
  wallpaper: $('#wallpaper'),
  fxCanvas: $('#fx-canvas'),
  greetingText: $('#greeting-text'),
  greetingName: $('#greeting-name'),
  dateLine: $('#date-line'),
  clockTime: $('#clock-time'),
  clockZone: $('#clock-zone'),
  searchForm: $('#search-form'),
  searchInput: $('#search-input'),
  searchKbd: $('#search-kbd'),
  searchClear: $('#search-clear'),
  searchHint: $('#search-hint'),
  engineBtn: $('#engine-btn'),
  engineBadge: $('#engine-badge'),
  engineName: $('#engine-name'),
  engineMenu: $('#engine-menu'),
  categoryBar: $('#category-bar'),
  resultNote: $('#result-note'),
  board: $('#board'),
  boardAdd: $('#board-add'),
  boardAddLabel: $('#board-add-label'),
  wallNext: $('#wall-next'),
  wallNextLabel: $('#wall-next-label'),
  openSettings: $('#open-settings'),
  openSettingsFooter: $('#open-settings-footer'),
  scrim: $('#scrim'),
  drawer: $('#drawer'),
  closeDrawer: $('#close-drawer'),
  themeGrid: $('#theme-grid'),
  sourceGrid: $('#source-grid'),
  drawerWallNext: $('#drawer-wall-next'),
  drawerWallNextLabel: $('#drawer-wall-next-label'),
  wallStatus: $('#wall-status'),
  blurRange: $('#blur-range'),
  blurVal: $('#blur-val'),
  overlayRange: $('#overlay-range'),
  overlayVal: $('#overlay-val'),
  particlesToggle: $('#particles-toggle'),
  exportSites: $('#export-sites'),
  importSites: $('#import-sites'),
  importFile: $('#import-file'),
  resetSites: $('#reset-sites'),
  resetPrefs: $('#reset-prefs'),
  sitesStatus: $('#sites-status'),
  modal: $('#site-modal'),
  modalCard: $('.modal-card'),
  closeModal: $('#close-modal'),
  cancelModal: $('#cancel-modal'),
  siteForm: $('#site-form'),
  siteName: $('#site-name'),
  siteUrl: $('#site-url'),
  siteCategory: $('#site-category'),
  siteDesc: $('#site-desc'),
  siteIcon: $('#site-icon'),
  formError: $('#form-error'),
  toasts: $('#toasts'),
  dock: $('.dock'),
};

/* ---------- 应用状态 ---------- */
const state = {
  prefs: { ...DEFAULT_PREFS },
  sitesConfig: null,
  defaultConfig: null,
  config: null,
  configSource: 'none', // 'default' | 'local' | 'none'
  query: '',
  category: 'all',
  columns: 3,
  lastMatched: 0,
};

let wallpaper = null;
let particles = null;
let drawerOpen = false;
let modalOpen = false;
let engineMenuOpen = false;
let lastFocusDrawer = null;
let lastFocusModal = null;
let storageWarned = false;
let resizeTimer = 0;
let composing = false;

/* ---------- 启动 ---------- */
init();

async function init() {
  const loaded = loadPrefs();
  state.prefs = normalizePrefs(loaded.prefs);
  state.sitesConfig = loaded.sitesConfig;
  if (loaded.prefersReducedMotion && !loaded.stored) state.prefs.particles = false;

  particles = new ParticleField(dom.fxCanvas);
  wallpaper = new WallpaperManager(dom.wallpaper, {
    onStatus: (text) => {
      dom.wallStatus.textContent = text;
    },
    onLoading: (loading) => {
      [dom.wallNext, dom.drawerWallNext].forEach((btn) => {
        btn.classList.toggle('is-loading', loading);
        btn.setAttribute('aria-busy', String(loading));
      });
      dom.wallNextLabel.textContent = loading ? '加载中…' : '换壁纸';
      dom.drawerWallNextLabel.textContent = loading ? '正在获取壁纸…' : '换一张壁纸';
    },
  });

  dom.greetingName.textContent = USER_NAME ? `，${USER_NAME}` : '';
  dom.clockZone.textContent = timezoneLabel();

  buildThemeGrid();
  buildSourceGrid();
  buildEngineMenu();
  bindEvents();
  applyPrefsToUI();
  updateClock();
  setInterval(updateClock, 1000);

  await loadConfig();
  buildCategoryBar();
  updateSitesStatus();
  renderBoard();

  const requested = state.prefs.source;
  wallpaper.load(requested).then((actual) => announceWallpaperResult(requested, actual));
}

function normalizePrefs(prefs) {
  const next = { ...DEFAULT_PREFS, ...prefs };
  if (!THEMES.some((t) => t.id === next.theme)) next.theme = DEFAULT_PREFS.theme;
  if (!WALLPAPER_SOURCES[next.source]) next.source = DEFAULT_PREFS.source;
  if (!ENGINES.some((e) => e.id === next.engine)) next.engine = DEFAULT_PREFS.engine;
  next.blur = Math.min(LIMITS.blur.max, Math.max(LIMITS.blur.min, Math.round(Number(next.blur) || 0)));
  next.overlay = Math.min(LIMITS.overlay.max, Math.max(LIMITS.overlay.min, Math.round(Number(next.overlay) || 0)));
  next.particles = Boolean(next.particles);
  return next;
}

function engineById(id) {
  return ENGINES.find((e) => e.id === id) || ENGINES[0];
}

/* ---------- 偏好应用 ---------- */
function applyPrefsToUI() {
  applyTheme(state.prefs.theme, { save: false });

  const engine = engineById(state.prefs.engine);
  dom.engineBadge.textContent = engine.short;
  dom.engineBadge.style.background = engine.color;
  dom.engineName.textContent = engine.name;
  dom.searchInput.placeholder = `用 ${engine.name} 搜索，或输入关键词筛选站点…`;
  updateEngineMenuState();
  setSearchHint();

  setRangeUI(dom.blurRange, state.prefs.blur);
  dom.blurVal.textContent = `${state.prefs.blur}px`;
  wallpaper.applyBlur(state.prefs.blur);

  setRangeUI(dom.overlayRange, state.prefs.overlay);
  dom.overlayVal.textContent = `${state.prefs.overlay}%`;
  wallpaper.applyOverlay(state.prefs.overlay);

  dom.particlesToggle.checked = state.prefs.particles;
  particles.setEnabled(state.prefs.particles);

  updateSourceChips();
}

function applyTheme(id, { save = true } = {}) {
  const theme = THEMES.find((t) => t.id === id) || THEMES[0];
  state.prefs.theme = theme.id;
  document.documentElement.dataset.theme = theme.id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.metaColor);
  particles.setTheme(theme.id);
  updateThemeCards();
  if (save) persist();
}

function persist() {
  const ok = saveState(state.prefs, state.sitesConfig);
  if (!ok && !storageWarned) {
    storageWarned = true;
    showToast('浏览器本地存储不可用，本次修改无法保存');
  }
}

function setRangeUI(input, value) {
  const min = Number(input.min);
  const max = Number(input.max);
  input.value = String(value);
  const pct = max === min ? 0 : ((value - min) / (max - min)) * 100;
  input.style.setProperty('--pct', `${pct}%`);
}

/* ---------- 时钟与问候 ---------- */
function updateClock() {
  const now = new Date();
  const time = formatTime(now);
  if (dom.clockTime.textContent !== time) dom.clockTime.textContent = time;
  const date = formatDate(now);
  if (dom.dateLine.textContent !== date) dom.dateLine.textContent = date;
  const greeting = greetingFor(now.getHours());
  if (dom.greetingText.textContent !== greeting) dom.greetingText.textContent = greeting;
}

/* ---------- 配置加载与站点数据 ---------- */
async function loadConfig() {
  let base = null;
  try {
    const res = await fetch('data/sites.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const checked = sanitizeConfig(await res.json());
    if (checked.ok) base = checked.config;
  } catch {
    base = null;
  }
  state.defaultConfig = base ? clone(base) : null;

  if (state.sitesConfig) {
    const checked = sanitizeConfig(state.sitesConfig);
    if (checked.ok) {
      state.config = clone(checked.config);
      state.configSource = 'local';
      return;
    }
    state.sitesConfig = null;
  }
  if (base) {
    state.config = clone(base);
    state.configSource = 'default';
    return;
  }
  state.config = null;
  state.configSource = 'none';
}

function persistSites() {
  state.sitesConfig = clone(state.config);
  state.configSource = 'local';
  persist();
  updateSitesStatus();
}

function updateSitesStatus() {
  if (state.configSource === 'local' && state.config) {
    dom.sitesStatus.textContent = `当前使用本地自定义配置（${state.config.sites.length} 个站点），导出并覆盖 data/sites.json 即可固化到源码。`;
  } else if (state.configSource === 'default' && state.config) {
    dom.sitesStatus.textContent = `当前读取自 data/sites.json（${state.config.sites.length} 个站点），前台修改只保存在此浏览器。`;
  } else {
    dom.sitesStatus.textContent = '未读取到 data/sites.json：请通过本地静态服务器打开站点。';
  }
}

function applyConfigChange() {
  if (state.config && state.category !== 'all' && !state.config.categories.some((c) => c.id === state.category)) {
    state.category = 'all';
  }
  buildCategoryBar();
  renderBoard();
  updateSitesStatus();
}

/* ---------- 分类标签 ---------- */
function buildCategoryBar() {
  const items = [{ id: 'all', name: '全部', icon: '🌐' }];
  if (state.config) items.push(...state.config.categories);
  dom.categoryBar.replaceChildren();
  items.forEach((cat) => {
    const btn = el('button', 'cat-pill');
    btn.type = 'button';
    btn.dataset.category = cat.id;
    btn.setAttribute('aria-pressed', String(cat.id === state.category));
    btn.append(el('span', 'cat-emoji', cat.icon || '✨'), el('span', '', cat.name));
    if (cat.id === state.category) btn.classList.add('is-active');
    btn.addEventListener('click', () => selectCategory(cat.id));
    dom.categoryBar.appendChild(btn);
  });
}

function selectCategory(id) {
  if (state.category === id) return;
  state.category = id;
  dom.categoryBar.querySelectorAll('.cat-pill').forEach((btn) => {
    const active = btn.dataset.category === id;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  renderBoard();
}

/* ---------- 导航面板 ---------- */
function computeColumns() {
  if (state.category !== 'all') return 1;
  const w = window.innerWidth;
  if (w >= 1080) return 3;
  if (w >= 700) return 2;
  return 1;
}

function estimateHeight(group) {
  return 54 + Math.ceil(group.sites.length / 2) * 64 + 30;
}

function renderBoard() {
  dom.board.replaceChildren();
  const hasConfig = Boolean(state.config);
  const isSingle = state.category !== 'all';
  dom.board.classList.toggle('is-single', isSingle);

  const filtered = hasConfig
    ? filterSites(state.config, { query: state.query, category: state.category })
    : { groups: [], total: 0, matched: 0 };

  state.lastMatched = filtered.matched;
  updateResultNote(filtered.matched);
  updateAddButton();

  if (!hasConfig) {
    dom.board.appendChild(buildEmptyState('none'));
    state.columns = 0;
    return;
  }
  if (filtered.groups.length === 0) {
    dom.board.appendChild(buildEmptyState('empty'));
    state.columns = 0;
    return;
  }

  const columnCount = computeColumns();
  state.columns = columnCount;
  dom.board.style.setProperty('--cols', String(columnCount));

  const columns = distributeColumns(filtered.groups, columnCount, estimateHeight);
  columns.forEach((items) => {
    if (!items.length) return;
    const col = el('div', 'board-col');
    items.forEach((group) => col.appendChild(buildSection(group)));
    dom.board.appendChild(col);
  });
}

function buildSection({ category, sites }) {
  const section = el('section', 'section');
  section.style.setProperty('--sec-color', category.color);

  const head = el('div', 'section-head');
  head.append(
    el('span', 'section-icon', category.icon || '✨'),
    el('h2', 'section-title', category.name),
    el('span', 'section-count', String(sites.length)),
  );

  const grid = el('div', 'site-grid');
  sites.forEach((site) => grid.appendChild(buildSite(site)));

  section.append(head, grid);
  return section;
}

function buildSite(site) {
  const wrap = el('div', 'site-wrap');

  const a = el('a', 'site-card');
  a.href = site.url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = site.desc ? `${site.name} · ${site.desc}` : site.name;

  const icon = el('span', 'site-icon');
  const mono = el('span', 'mono', firstGlyph(site.name));
  mono.style.background = monoGradient(site.color);
  icon.appendChild(mono);
  attachFavicon(icon, site);

  const text = el('span', 'site-text');
  text.append(el('span', 'site-name', site.name), el('span', 'site-desc', site.desc || hostOf(site.url)));

  a.append(icon, text);

  const del = el('button', 'site-del', '×');
  del.type = 'button';
  del.title = `移除「${site.name}」`;
  del.setAttribute('aria-label', `移除 ${site.name}`);
  del.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    removeSite(site.id);
  });

  wrap.append(a, del);
  return wrap;
}

function attachFavicon(icon, site) {
  const host = hostOf(site.url);
  if (!host) return;
  const chain = site.icon ? [site.icon] : [];
  FAVICON_PROVIDERS.forEach((fn) => chain.push(fn(host)));
  if (!chain.length) return;

  const img = new Image();
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  let index = 0;

  const tryNext = () => {
    index += 1;
    if (index < chain.length) img.src = chain[index];
    else img.remove();
  };
  img.addEventListener('load', () => icon.classList.add('is-fav'));
  img.addEventListener('error', tryNext);
  img.src = chain[0];
  icon.appendChild(img);
}

function buildEmptyState(kind) {
  const box = el('div', 'empty-state');
  const actions = el('div', 'empty-actions');

  if (kind === 'none') {
    box.append(
      el('div', 'empty-emoji', '🗂️'),
      el('h2', 'empty-title', '没有读到站点数据'),
    );
    box.appendChild(
      el('p', 'empty-text', '请用本地静态服务器打开本站（在 anime-nav 目录运行 python3 -m http.server），并确认 data/sites.json 文件存在且为合法 JSON。'),
    );
    const reload = el('button', 'btn btn-primary', '重新加载');
    reload.type = 'button';
    reload.addEventListener('click', () => window.location.reload());
    actions.appendChild(reload);
    box.appendChild(actions);
    return box;
  }

  const engine = engineById(state.prefs.engine);
  box.append(el('div', 'empty-emoji', '🔍'), el('h2', 'empty-title', `没有找到匹配「${state.query}」的站点`));
  box.appendChild(
    el('p', 'empty-text', '试试换个关键词（支持站点名称、描述、拼音缩写与网址），或者直接按 Enter 搜索网页。'),
  );

  const searchBtn = el('button', 'btn btn-primary', `用 ${engine.name} 搜索「${state.query}」`);
  searchBtn.type = 'button';
  searchBtn.addEventListener('click', submitSearch);
  const clearBtn = el('button', 'btn', '清空搜索');
  clearBtn.type = 'button';
  clearBtn.addEventListener('click', clearSearch);
  actions.append(searchBtn, clearBtn);
  box.appendChild(actions);
  return box;
}

function updateResultNote(matched) {
  if (state.query) {
    dom.resultNote.hidden = false;
    const engine = engineById(state.prefs.engine);
    dom.resultNote.textContent = matched > 0
      ? `找到 ${matched} 个匹配「${state.query}」的站点 · 按 Enter 用 ${engine.name} 搜索网页`
      : `本地没有匹配「${state.query}」的站点 · 按 Enter 用 ${engine.name} 搜索网页`;
    return;
  }
  if (state.category !== 'all' && state.config) {
    const cat = state.config.categories.find((c) => c.id === state.category);
    if (cat) {
      dom.resultNote.hidden = false;
      dom.resultNote.textContent = `${cat.icon || '✨'} ${cat.name} · 共 ${matched} 个站点`;
      return;
    }
  }
  dom.resultNote.hidden = true;
}

function updateAddButton() {
  const cat = state.config && state.category !== 'all'
    ? state.config.categories.find((c) => c.id === state.category)
    : null;
  dom.boardAddLabel.textContent = cat ? `添加站点到「${cat.name}」` : '添加自定义站点';
}

/* ---------- 站点增删改 ---------- */
function removeSite(id) {
  if (!state.config) return;
  const index = state.config.sites.findIndex((s) => s.id === id);
  if (index < 0) return;
  const [removed] = state.config.sites.splice(index, 1);
  persistSites();
  renderBoard();
  showToast(`已移除「${removed.name}」`, {
    actionLabel: '撤销',
    duration: 6000,
    onAction: () => {
      if (!state.config) return;
      const at = Math.min(index, state.config.sites.length);
      state.config.sites.splice(at, 0, removed);
      persistSites();
      renderBoard();
    },
  });
}

function populateCategorySelect() {
  dom.siteCategory.replaceChildren();
  const cats = state.config ? state.config.categories : [];
  cats.forEach((cat) => {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = cat.icon ? `${cat.icon} ${cat.name}` : cat.name;
    dom.siteCategory.appendChild(opt);
  });
  if (state.category !== 'all' && cats.some((c) => c.id === state.category)) {
    dom.siteCategory.value = state.category;
  } else if (cats.length) {
    dom.siteCategory.value = cats[0].id;
  }
}

function openModal() {
  if (!state.config) {
    showToast('尚未读取到站点数据，无法添加站点');
    return;
  }
  dom.siteForm.reset();
  populateCategorySelect();
  dom.formError.hidden = true;
  lastFocusModal = document.activeElement;
  modalOpen = true;
  dom.modal.hidden = false;
  requestAnimationFrame(() => dom.modal.classList.add('is-open'));
  setTimeout(() => dom.siteName.focus(), 80);
}

function closeModal() {
  if (!modalOpen) return;
  modalOpen = false;
  dom.modal.classList.remove('is-open');
  dom.formError.hidden = true;
  setTimeout(() => {
    if (!modalOpen) dom.modal.hidden = true;
  }, 240);
  if (lastFocusModal && typeof lastFocusModal.focus === 'function') lastFocusModal.focus();
}

function showFormError(message) {
  dom.formError.textContent = message;
  dom.formError.hidden = false;
}

function handleSiteSubmit(event) {
  event.preventDefault();
  dom.formError.hidden = true;
  const name = dom.siteName.value.trim();
  const url = normalizeUrl(dom.siteUrl.value);
  const category = dom.siteCategory.value;
  const desc = dom.siteDesc.value.trim();
  const iconRaw = dom.siteIcon.value.trim();

  if (!name) {
    showFormError('请填写站点名称');
    dom.siteName.focus();
    return;
  }
  if (!url) {
    showFormError('网址格式不正确，请输入例如 https://example.com');
    dom.siteUrl.focus();
    return;
  }
  if (iconRaw && !/^https?:\/\//i.test(iconRaw)) {
    showFormError('图标地址需以 http:// 或 https:// 开头，或留空让系统自动获取');
    dom.siteIcon.focus();
    return;
  }
  if (!state.config || !state.config.categories.some((c) => c.id === category)) {
    showFormError('请选择有效的分类');
    return;
  }

  const site = {
    id: `custom-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
    name: name.slice(0, 40),
    url,
    category,
    desc: desc.slice(0, 80),
    keywords: name,
    color: deriveColor(name),
  };
  if (iconRaw) site.icon = iconRaw;

  state.config.sites.push(site);
  persistSites();
  renderBoard();
  closeModal();
  showToast(`已添加「${site.name}」`);
}

/* ---------- 导出 / 导入 / 重置 ---------- */
function exportSites() {
  if (!state.config) {
    showToast('没有可导出的站点配置');
    return;
  }
  const data = JSON.stringify(state.config, null, 2) + '\n';
  const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sites.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  showToast('已导出 sites.json · 覆盖 data/sites.json 即可固化到源码');
}

async function handleImportFile(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > 512 * 1024) {
    showToast('文件过大（超过 512KB），不像是站点配置');
    return;
  }
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const checked = sanitizeConfig(parsed);
    if (!checked.ok) {
      showToast(`导入失败：${checked.error}`);
      return;
    }
    state.config = clone(checked.config);
    persistSites();
    applyConfigChange();
    showToast(`已导入 ${state.config.sites.length} 个站点（保存在此浏览器）`);
  } catch {
    showToast('导入失败：不是合法的 JSON 文件');
  }
}

function resetSites() {
  if (!state.defaultConfig) {
    showToast('没有可恢复的默认配置（data/sites.json 未读取到）');
    return;
  }
  state.config = clone(state.defaultConfig);
  state.sitesConfig = null;
  persist();
  applyConfigChange();
  showToast('已恢复为 data/sites.json 的默认站点');
}

function resetPrefs() {
  state.prefs = { ...DEFAULT_PREFS };
  applyPrefsToUI();
  persist();
  const requested = state.prefs.source;
  wallpaper.load(requested).then((actual) => announceWallpaperResult(requested, actual));
  showToast('已重置全部偏好');
}

/* ---------- 壁纸 ---------- */
function announceWallpaperResult(requested, actual) {
  if (requested === 'solid') return;
  if (actual && actual !== requested && actual !== 'solid' && WALLPAPER_SOURCES[actual]) {
    if (state.prefs.source !== requested) return;
    showToast(`「${WALLPAPER_SOURCES[requested].name}」暂时不可用，已切换为 ${WALLPAPER_SOURCES[actual].name}`);
  } else if (actual === 'solid' && state.prefs.source === requested) {
    showToast('壁纸接口暂时不可用，已回退为纯色清新背景');
  }
}

async function nextWallpaper() {
  if (wallpaper.loading) return;
  if (state.prefs.source === 'solid') {
    showToast('当前为纯色清新背景，可在「设置 → 壁纸源」切换为动漫壁纸');
    return;
  }
  const requested = state.prefs.source;
  const actual = await wallpaper.load(requested);
  if (state.prefs.source !== requested) return;
  announceWallpaperResult(requested, actual);
}

function setSource(key) {
  if (!WALLPAPER_SOURCES[key]) return;
  const changed = state.prefs.source !== key;
  state.prefs.source = key;
  updateSourceChips();
  persist();
  if (!changed && key !== 'solid') {
    // 再次点击当前壁纸源也当作「换一张」
    nextWallpaper();
    return;
  }
  const requested = key;
  wallpaper.load(key).then((actual) => {
    if (state.prefs.source !== requested) return;
    announceWallpaperResult(requested, actual);
  });
}

/* ---------- 抽屉控件 ---------- */
function buildThemeGrid() {
  dom.themeGrid.replaceChildren();
  THEMES.forEach((theme) => {
    const btn = el('button', 'theme-card');
    btn.type = 'button';
    btn.dataset.theme = theme.id;
    btn.setAttribute('role', 'radio');
    const swatch = el('span', 'theme-swatch');
    theme.colors.forEach((color) => {
      const i = document.createElement('i');
      i.style.background = color;
      swatch.appendChild(i);
    });
    const meta = el('span', 'theme-meta');
    meta.append(el('strong', '', theme.name), el('small', '', theme.tag));
    btn.append(swatch, meta);
    btn.addEventListener('click', () => applyTheme(theme.id));
    dom.themeGrid.appendChild(btn);
  });
  updateThemeCards();
}

function updateThemeCards() {
  dom.themeGrid.querySelectorAll('.theme-card').forEach((btn) => {
    const active = btn.dataset.theme === state.prefs.theme;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
}

function buildSourceGrid() {
  dom.sourceGrid.replaceChildren();
  Object.entries(WALLPAPER_SOURCES).forEach(([key, src]) => {
    const btn = el('button', 'source-chip');
    btn.type = 'button';
    btn.dataset.source = key;
    btn.setAttribute('role', 'radio');
    btn.title = src.build ? `从 ${src.name} 随机获取一张横屏动漫壁纸` : '不加载图片，只显示随配色变化的柔和渐变';
    const strong = el('strong');
    strong.append(el('span', 'dot'), document.createTextNode(src.name));
    btn.append(strong, el('small', '', src.tag));
    btn.addEventListener('click', () => setSource(key));
    dom.sourceGrid.appendChild(btn);
  });
  updateSourceChips();
}

function updateSourceChips() {
  dom.sourceGrid.querySelectorAll('.source-chip').forEach((btn) => {
    const active = btn.dataset.source === state.prefs.source;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
}

/* ---------- 搜索引擎 ---------- */
function buildEngineMenu() {
  dom.engineMenu.replaceChildren();
  ENGINES.forEach((engine) => {
    const li = document.createElement('li');
    const btn = el('button', 'engine-option');
    btn.type = 'button';
    btn.dataset.engine = engine.id;
    btn.setAttribute('role', 'option');
    const badge = el('span', 'engine-badge', engine.short);
    badge.style.background = engine.color;
    btn.append(badge, el('span', '', engine.name), el('small', '', '搜索'));
    btn.addEventListener('click', () => {
      selectEngine(engine.id);
      closeEngineMenu();
      dom.searchInput.focus();
    });
    li.appendChild(btn);
    dom.engineMenu.appendChild(li);
  });
}

function updateEngineMenuState() {
  const current = engineById(state.prefs.engine);
  dom.engineMenu.querySelectorAll('.engine-option').forEach((opt) => {
    const on = opt.dataset.engine === current.id;
    opt.classList.toggle('is-selected', on);
    opt.setAttribute('aria-selected', String(on));
    const small = opt.querySelector('small');
    if (small) small.textContent = on ? '当前使用' : '搜索';
  });
}

function selectEngine(id) {
  if (!ENGINES.some((e) => e.id === id)) return;
  state.prefs.engine = id;
  const engine = engineById(id);
  dom.engineBadge.textContent = engine.short;
  dom.engineBadge.style.background = engine.color;
  dom.engineName.textContent = engine.name;
  dom.searchInput.placeholder = `用 ${engine.name} 搜索，或输入关键词筛选站点…`;
  updateEngineMenuState();
  setSearchHint();
  if (state.query) updateResultNote(state.lastMatched); // 提示里的引擎名同步刷新
  persist();
}

function openEngineMenu() {
  engineMenuOpen = true;
  dom.engineMenu.hidden = false;
  dom.engineBtn.setAttribute('aria-expanded', 'true');
}

function closeEngineMenu() {
  if (!engineMenuOpen) return;
  engineMenuOpen = false;
  dom.engineMenu.hidden = true;
  dom.engineBtn.setAttribute('aria-expanded', 'false');
}

/* ---------- 搜索与筛选 ---------- */
function setSearchHint() {
  const engine = engineById(state.prefs.engine);
  const kbdEl = (text) => el('kbd', '', text);
  dom.searchHint.replaceChildren();
  if (state.query) {
    dom.searchHint.append(
      '按 ', kbdEl('Enter'), ` 用 ${engine.name} 搜索「${state.query}」`,
      document.createTextNode(' · 点击站点卡片直达'),
    );
  } else {
    dom.searchHint.append(
      '按 ', kbdEl('/'), ' 或 ', kbdEl('Ctrl'), '+', kbdEl('K'),
      ' 聚焦 · ', kbdEl('Esc'), ' 清空 · ', kbdEl('Enter'), ' 搜索网页',
    );
  }
}

function updateSearchBoxUI() {
  const hasText = dom.searchInput.value.length > 0;
  dom.searchForm.classList.toggle('is-filled', hasText);
  dom.searchClear.hidden = !hasText;
  setSearchHint();
}

function handleSearchInput() {
  state.query = dom.searchInput.value.trim();
  updateSearchBoxUI();
  renderBoard();
}

function clearSearch() {
  dom.searchInput.value = '';
  state.query = '';
  updateSearchBoxUI();
  renderBoard();
  dom.searchInput.focus();
}

function submitSearch() {
  const query = dom.searchInput.value.trim();
  if (!query) {
    dom.searchInput.focus();
    return;
  }
  window.open(buildSearchUrl(state.prefs.engine, query), '_blank', 'noopener,noreferrer');
}

function focusSearch() {
  dom.searchInput.focus();
  dom.searchInput.select();
}

/* ---------- 抽屉 / 弹窗开关 ---------- */
function openDrawer() {
  if (drawerOpen) return;
  drawerOpen = true;
  lastFocusDrawer = document.activeElement;
  dom.scrim.hidden = false;
  dom.drawer.classList.add('is-open');
  dom.drawer.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => dom.scrim.classList.add('is-visible'));
  setTimeout(() => dom.closeDrawer.focus(), 80);
}

function closeDrawer() {
  if (!drawerOpen) return;
  drawerOpen = false;
  dom.drawer.classList.remove('is-open');
  dom.drawer.setAttribute('aria-hidden', 'true');
  dom.scrim.classList.remove('is-visible');
  setTimeout(() => {
    if (!drawerOpen) dom.scrim.hidden = true;
  }, 380);
  if (lastFocusDrawer && typeof lastFocusDrawer.focus === 'function') lastFocusDrawer.focus();
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function trapTab(container, event) {
  if (event.key !== 'Tab') return;
  const items = Array.from(container.querySelectorAll(FOCUSABLE)).filter((node) => node.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/* ---------- 轻提示 ---------- */
function showToast(message, { actionLabel, onAction, duration = 3600 } = {}) {
  const toast = el('div', 'toast');
  toast.appendChild(el('span', 'toast-msg', message));
  let timer = 0;
  const dismiss = () => {
    clearTimeout(timer);
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 260);
  };
  if (actionLabel) {
    const action = el('button', 'toast-action', actionLabel);
    action.type = 'button';
    action.addEventListener('click', () => {
      if (typeof onAction === 'function') onAction();
      dismiss();
    });
    toast.appendChild(action);
  }
  dom.toasts.appendChild(toast);
  while (dom.toasts.children.length > 3) dom.toasts.firstElementChild.remove();
  timer = setTimeout(dismiss, duration);
}

/* ---------- 事件绑定 ---------- */
function bindEvents() {
  /* 搜索 */
  dom.searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    submitSearch();
  });
  dom.searchInput.addEventListener('input', () => {
    if (composing) return;
    handleSearchInput();
  });
  dom.searchInput.addEventListener('compositionstart', () => {
    composing = true;
  });
  dom.searchInput.addEventListener('compositionend', () => {
    composing = false;
    handleSearchInput();
  });
  dom.searchClear.addEventListener('click', () => {
    clearSearch();
  });
  dom.engineBtn.addEventListener('click', () => {
    if (engineMenuOpen) closeEngineMenu();
    else openEngineMenu();
  });
  document.addEventListener('click', (event) => {
    if (!engineMenuOpen) return;
    const target = event.target;
    if (target instanceof Element && (target.closest('#engine-btn') || target.closest('#engine-menu'))) return;
    closeEngineMenu();
  });

  /* 全局键盘 */
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (modalOpen) {
        closeModal();
        return;
      }
      if (drawerOpen) {
        closeDrawer();
        return;
      }
      if (engineMenuOpen) {
        closeEngineMenu();
        dom.engineBtn.focus();
        return;
      }
      if (document.activeElement === dom.searchInput) {
        event.preventDefault();
        if (dom.searchInput.value) clearSearch();
        else dom.searchInput.blur();
      }
      return;
    }

    if (modalOpen) {
      if (dom.modalCard) trapTab(dom.modalCard, event);
      return;
    }
    if (drawerOpen) {
      trapTab(dom.drawer, event);
      return;
    }

    const target = event.target;
    const typing = target instanceof HTMLElement && (
      target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable
    );

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      focusSearch();
      return;
    }
    if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      focusSearch();
      return;
    }
    if ((event.key === 'r' || event.key === 'R') && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      nextWallpaper();
    }
  });

  /* 记住焦点在弹窗/抽屉内 */
  document.addEventListener('focusin', (event) => {
    if (modalOpen && dom.modalCard && event.target instanceof Node && !dom.modalCard.contains(event.target)) {
      dom.siteName.focus();
    } else if (drawerOpen && event.target instanceof Node && !dom.drawer.contains(event.target) && !dom.dock.contains(event.target)) {
      dom.closeDrawer.focus();
    }
  });

  /* 抽屉 */
  dom.openSettings.addEventListener('click', openDrawer);
  dom.openSettingsFooter.addEventListener('click', openDrawer);
  dom.closeDrawer.addEventListener('click', closeDrawer);
  dom.scrim.addEventListener('click', closeDrawer);

  dom.blurRange.addEventListener('input', () => {
    const value = Number(dom.blurRange.value);
    state.prefs.blur = value;
    setRangeUI(dom.blurRange, value);
    dom.blurVal.textContent = `${value}px`;
    wallpaper.applyBlur(value);
    persist();
  });
  dom.overlayRange.addEventListener('input', () => {
    const value = Number(dom.overlayRange.value);
    state.prefs.overlay = value;
    setRangeUI(dom.overlayRange, value);
    dom.overlayVal.textContent = `${value}%`;
    wallpaper.applyOverlay(value);
    persist();
  });
  dom.particlesToggle.addEventListener('change', () => {
    state.prefs.particles = dom.particlesToggle.checked;
    particles.setEnabled(state.prefs.particles);
    persist();
  });

  dom.wallNext.addEventListener('click', nextWallpaper);
  dom.drawerWallNext.addEventListener('click', nextWallpaper);

  /* 站点数据 */
  dom.exportSites.addEventListener('click', exportSites);
  dom.importSites.addEventListener('click', () => dom.importFile.click());
  dom.importFile.addEventListener('change', handleImportFile);
  dom.resetSites.addEventListener('click', resetSites);
  dom.resetPrefs.addEventListener('click', resetPrefs);

  /* 添加站点弹窗 */
  dom.boardAdd.addEventListener('click', openModal);
  dom.closeModal.addEventListener('click', closeModal);
  dom.cancelModal.addEventListener('click', closeModal);
  dom.siteForm.addEventListener('submit', handleSiteSubmit);
  dom.siteForm.addEventListener('input', () => {
    dom.formError.hidden = true;
  });
  dom.modal.addEventListener('mousedown', (event) => {
    if (event.target === dom.modal) closeModal();
  });

  /* 视口变化时重新计算瀑布流列数 */
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!state.config) return;
      const next = computeColumns();
      if (next !== state.columns) renderBoard();
    }, 140);
  });
}
