// =============================================================
// zhihuAuth.js —— 知乎登录态 + 授权即入驻
// 后端 /api/auth-* 由 Serverless Function 提供；凭证未配置时自动降级为访客。
// 浏览器不接触任何知乎 Token，只拿应用自己的 HttpOnly 会话 Cookie。
// =============================================================

const API = {
  me: '/api/auth-me',
  login: '/api/auth-zhihu',
  logout: '/api/auth-logout',
  user: '/api/zhihu-user',
};

/** 查询当前登录态。未配置 / 未登录都返回 { loggedIn:false }，不抛错。 */
export async function getZhihuSession() {
  try {
    const r = await fetch(API.me, { credentials: 'include' });
    if (!r.ok) return { loggedIn: false, configured: false };
    return await r.json();
  } catch {
    return { loggedIn: false, configured: false };
  }
}

/** 跳转知乎授权（由后端 302 到知乎） */
export function loginWithZhihu() {
  window.location.href = API.login;
}

/** 退出登录 */
export async function logoutZhihu() {
  try {
    await fetch(API.logout, { method: 'POST', credentials: 'include' });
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
      const r = await fetch(`${API.user}?${params}`, { credentials: 'include' });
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
