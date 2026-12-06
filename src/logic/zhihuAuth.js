// =============================================================
// zhihuAuth.js —— 知乎登录态 + 授权即入驻
// 后端由 CloudBase 云函数 zhihuApi 经 HTTP 网关提供（Vercel 版 api/*.js 亦可复用）。
// 浏览器只保存一段服务端加密的会话密文（localStorage），不接触任何明文知乎 Token。
// 网关地址由 VITE_API_BASE 配置；留空则走同源 /api（本地 dev / Vercel）。
// =============================================================

const API_BASE = String(import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
const API = {
  me: `${API_BASE}/api/auth-me`,
  login: `${API_BASE}/api/auth-zhihu`,
  logout: `${API_BASE}/api/auth-logout`,
  user: `${API_BASE}/api/zhihu-user`,
};

const SESSION_KEY = 'cgc.zhihu.session.v1';

function getToken() {
  try { return window.localStorage.getItem(SESSION_KEY) || ''; } catch { return ''; }
}

function setToken(token) {
  try { window.localStorage.setItem(SESSION_KEY, token); } catch {}
}

function clearToken() {
  try { window.localStorage.removeItem(SESSION_KEY); } catch {}
}

const JUST_LOGGED_KEY = 'cgc.zhihu.justLogged.v1';
/** 回调刚落地时返回 true，供 App 跳过序章直接进入星系；读取后清除，避免刷新后重复跳。 */
export function didJustLoginWithZhihu() {
  try {
    if (window.sessionStorage.getItem(JUST_LOGGED_KEY) !== '1') return false;
    window.sessionStorage.removeItem(JUST_LOGGED_KEY);
    return true;
  } catch {
    return false;
  }
}

function authHeaders() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** 回调后 token 以 #zhihu_session= 形式回到前端，读取并立即从地址栏清除。 */
function consumeHashToken() {
  if (typeof window === 'undefined') return;
  const hash = window.location.hash || '';
  if (!hash.includes('zhihu_session=')) return;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const token = params.get('zhihu_session');
  if (token) {
    setToken(token);
    try { window.sessionStorage.setItem(JUST_LOGGED_KEY, '1'); } catch {}
  }
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

consumeHashToken();
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', consumeHashToken);
}

/** 查询当前登录态。未配置 / 未登录都返回 { loggedIn:false }，不抛错。 */
export async function getZhihuSession() {
  try {
    const r = await fetch(API.me, { headers: authHeaders() });
    if (!r.ok) return { loggedIn: false, configured: false };
    return await r.json();
  } catch {
    return { loggedIn: false, configured: false };
  }
}

/** 跳转知乎授权：云函数返回授权 URL，前端自行跳转（避开网关 302 兼容问题） */
export async function loginWithZhihu() {
  try {
    const r = await fetch(API.login);
    const d = await r.json();
    if (d?.url) {
      window.location.href = d.url;
      return;
    }
  } catch {}
  // 兼容旧版后端：直接跳转让后端 302
  window.location.href = API.login;
}

/** 退出登录：无状态会话，清除本地密文即可 */
export async function logoutZhihu() {
  clearToken();
  try {
    await fetch(API.logout, { method: 'POST' });
  } catch {}
}

/** 是否展示登录入口：前端开关 + 后端配置双重判断 */
export function loginEnabled() {
  return String(import.meta.env.VITE_ZHIHU_LOGIN_ENABLED || '').toLowerCase() === 'true';
}

/**
 * 授权即入驻：拉取用户公开数据 → 映射为星系初始化参数。
 * 只取列表与摘要，不读全文（全文接口仅限 Access Secret 所属账号）。
 * 任何失败都返回 null，由调用方维持默认初始星系。
 */
export async function buildGalaxyFromZhihu() {
  const session = await getZhihuSession();
  if (!session.loggedIn) return null;

  const safeFetch = async (endpoint, extra = {}) => {
    try {
      const params = new URLSearchParams({ endpoint, ...extra });
      const r = await fetch(`${API.user}?${params}`, { headers: authHeaders() });
      if (!r.ok) return [];
      const d = await r.json();
      const data = d?.Data || d?.data || {};
      return Array.isArray(data.Items || data.items) ? (data.Items || data.items) : [];
    } catch {
      return [];
    }
  };

  const [contents, followees, favorites] = await Promise.all([
    safeFetch('contents', { ContentType: 'all', Limit: 20, SortField: 'ts', SortOrder: 'desc' }),
    safeFetch('followees', { Limit: 20 }),
    safeFetch('favorites/recent', { Limit: 20 }),
  ]);

  // 兴趣关键词 → 四星域强度。只做轻量启发式，不上传任何数据。
  const text = [
    ...contents.map(c => `${c.Title || c.title || ''} ${c.Summary || c.summary || ''}`),
    ...favorites.map(f => `${f.Title || f.title || ''} ${f.Summary || f.summary || ''}`),
    ...followees.map(f => f.Name || f.name || f.fullname || ''),
  ].join(' ');

  const has = (arr) => arr.some(k => text.includes(k));
  const intensity = {
    Mind: has(['考研', '学术', '论文', '算法', '编程', '工作', '职场', '效率', '学习']) ? 0.9 : 0.5,
    Body: has(['睡眠', '健身', '跑步', '身体', '健康', '养生', '疲惫', '作息']) ? 0.9 : 0.5,
    Spirit: has(['情绪', '心理', '关系', '情感', '孤独', '共情', '亲密', '焦虑']) ? 0.9 : 0.5,
    Vocation: has(['创业', '项目', '目标', '职业', '成长', '读书', '写作', '自律']) ? 0.9 : 0.5,
  };

  return {
    profile: session.profile || null,
    intensity,
    counts: {
      contents: contents.length,
      followees: followees.length,
      favorites: favorites.length,
    },
    // 保留标题与链接，作为"你认可过的声音"/"你输出过的"的可点击来源
    anchors: {
      outputs: contents.slice(0, 3).map(c => ({ title: c.Title || c.title || '', url: c.Url || c.url || '' })),
      favorites: favorites.slice(0, 3).map(f => ({ title: f.Title || f.title || '', url: f.Url || f.url || '' })),
    },
  };
}
