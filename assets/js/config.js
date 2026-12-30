/**
 * 樱语导航 · 全局配置
 * 想改称呼、默认主题、壁纸接口或搜索引擎，都在这个文件里改。
 */

/** localStorage 键名（切换主题的预绘制脚本 index.html 里也用了同一个键） */
export const STORAGE_KEY = 'anime-nav:v1';

/** 首页问候语里的名字，留空字符串则只显示问候语 */
export const USER_NAME = 'MOIK';

/** 4 套清新配色（颜色依次为：底色 / 浅色 / 中间色 / 主色 / 深墨色） */
export const THEMES = [
  {
    id: 'mint',
    name: '薄荷苏打',
    tag: '推荐 · 清新薄荷',
    colors: ['#F0FAF6', '#C8EFE0', '#7FD8BE', '#3FA98C', '#1E4D44'],
    metaColor: '#F0FAF6',
    particles: 'petal',
  },
  {
    id: 'sea',
    name: '海盐蓝',
    tag: '通透 · 清凉海风',
    colors: ['#F3F9FF', '#D4EBFF', '#8FCBF5', '#4C9BD6', '#1F4E73'],
    metaColor: '#F3F9FF',
    particles: 'spark',
  },
  {
    id: 'sakura',
    name: '樱花奶昔',
    tag: '柔和 · 粉甜少女',
    colors: ['#FFF7F9', '#FFE0EA', '#FFB3C8', '#EE7E9D', '#6B3F4E'],
    metaColor: '#FFF7F9',
    particles: 'petal',
  },
  {
    id: 'night',
    name: '夜间深空',
    tag: '护眼 · 深蓝暗色',
    colors: ['#0A101C', '#131E33', '#26365A', '#7FB0F0', '#E7EEF8'],
    metaColor: '#0A101C',
    particles: 'star',
  },
];

/** 搜索引擎（build 接收已 encodeURIComponent 的关键词） */
export const ENGINES = [
  { id: 'google', name: 'Google', short: 'G', color: '#4285F4', build: (q) => `https://www.google.com/search?q=${q}` },
  { id: 'bing', name: '必应', short: 'B', color: '#0E9F8E', build: (q) => `https://www.bing.com/search?q=${q}` },
  { id: 'baidu', name: '百度', short: '度', color: '#2932E1', build: (q) => `https://www.baidu.com/s?wd=${q}` },
  { id: 'bilibili', name: 'B站', short: '番', color: '#FB7299', build: (q) => `https://search.bilibili.com/all?keyword=${q}` },
  { id: 'github', name: 'GitHub', short: 'GH', color: '#24292F', build: (q) => `https://github.com/search?q=${q}` },
];

/** 随机动漫壁纸接口（t 为防缓存时间戳） */
export const WALLPAPER_SOURCES = {
  weirain: {
    name: '微雨 API',
    tag: '推荐 · 横屏原图直出',
    build: (t) => `https://api.weirain.com/pc?t=${t}`,
  },
  zhuqiy: {
    name: 'ZHUQIY',
    tag: '302 跳转 · 横屏 webp',
    build: (t) => `https://rimg.zhuqiy.top/api/random?type=pc&t=${t}`,
  },
  picre: {
    name: 'Pic.re',
    tag: 'Cloudflare 直出 webp',
    build: (t) => `https://pic.re/image?t=${t}`,
  },
  solid: {
    name: '纯色清新背景',
    tag: '零请求 · 省流量',
    build: null,
  },
};

/** 壁纸加载失败时，按这个顺序回退（最后兜底为纯色背景） */
export const WALLPAPER_FALLBACK_ORDER = ['weirain', 'zhuqiy', 'picre'];

/** 默认偏好 */
export const DEFAULT_PREFS = {
  theme: 'mint',
  source: 'weirain',
  blur: 6,
  overlay: 38,
  particles: true,
  engine: 'google',
};

export const LIMITS = {
  blur: { min: 0, max: 16 },
  overlay: { min: 0, max: 80 },
  wallpaperTimeoutMs: 14000,
};

/** 飘落特效各主题的配色与形态 */
export const PARTICLE_STYLES = {
  mint: { kind: 'petal', colors: ['#FFFFFF', '#C8EFE0', '#FFE4EC', '#A9E8D4'], glow: '#FFFFFF' },
  sea: { kind: 'spark', colors: ['#FFFFFF', '#D4EBFF', '#BFE3FF', '#E8F4FF'], glow: '#8FCBF5' },
  sakura: { kind: 'petal', colors: ['#FFC7D8', '#FFB3C8', '#FFE0EA', '#FFFFFF'], glow: '#FFD6E3' },
  night: { kind: 'star', colors: ['#E7EEF8', '#A9C7FF', '#FFF1C9', '#C7B8FF'], glow: '#7FB0F0' },
};

/** 自定义站点没有指定颜色时，从这里按名字取色 */
export const MONO_COLORS = [
  '#3FA98C', '#4C9BD6', '#EE7E9D', '#8E7CF2', '#E6A23C', '#2BB3A3',
  '#F2789F', '#5B7CFA', '#E2694A', '#3D9BE0', '#7A9E3A', '#B36AE2',
];

/** 分类图标兜底 */
export const CATEGORY_ICON_FALLBACK = '✨';

/** 站点图标服务（按顺序尝试，全部失败时保留彩色首字徽标） */
export const FAVICON_PROVIDERS = [
  (host) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`,
  (host) => `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`,
];
