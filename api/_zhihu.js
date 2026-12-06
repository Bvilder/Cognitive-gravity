// =============================================================
// 知乎 OAuth / 开放平台 服务端公共模块
// 只在 Serverless 环境运行；所有密钥仅存在于服务端环境变量。
// 参考：知乎黑客松 OAuth 接入 / 用户数据 API / 授权用户基础信息 API
// =============================================================

const APP_ID = process.env.ZHIHU_OAUTH_APP_ID || '';
const APP_KEY = process.env.ZHIHU_OAUTH_APP_KEY || '';
const REDIRECT_URI = process.env.ZHIHU_OAUTH_REDIRECT_URI || '';
const ACCESS_SECRET = process.env.ZHIHU_ACCESS_SECRET || '';

export const CONFIGURED = !!(APP_ID && APP_KEY && REDIRECT_URI && ACCESS_SECRET);

const AUTH_URL = 'https://openapi.zhihu.com/authorize';
const TOKEN_URL = 'https://openapi.zhihu.com/access_token';
const PROFILE_URL = 'https://openapi.zhihu.com/user';

const COOKIE = 'cgc_session';
const SESSION_TTL = 7 * 24 * 3600 * 1000;

// 常驻单进程 Demo 用进程内 Map；多实例/Serverless 请替换为共享会话存储。
const sessions = new Map();

function rand(bytes = 24) {
  const arr = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

function setCookie(res, sid) {
  res.setHeader('Set-Cookie',
    `${COOKIE}=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL / 1000)}`);
}

function readCookie(req) {
  const raw = req.headers?.cookie || '';
  const hit = raw.split(';').map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`));
  return hit ? hit.slice(COOKIE.length + 1) : '';
}

export function getSession(req) {
  const sid = readCookie(req);
  if (!sid) return null;
  const s = sessions.get(sid);
  if (!s) return null;
  if (Date.now() - s.at > SESSION_TTL || (s.expiresAt && Date.now() > s.expiresAt)) {
    sessions.delete(sid);
    return null;
  }
  return s;
}

export function clearSession(req, res) {
  const sid = readCookie(req);
  if (sid) sessions.delete(sid);
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

function json(res, code, data) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

/** 跳转知乎授权页 */
export function startAuth(req, res) {
  if (!CONFIGURED) return json(res, 503, { error: 'ZHIHU_NOT_CONFIGURED', message: '知乎凭证未配置' });
  const state = rand();
  // state 以 Cookie 承载，回调时比对（防 CSRF）
  res.setHeader('Set-Cookie', `zhihu_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  const params = new URLSearchParams({
    app_id: APP_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    state,
  });
  res.statusCode = 302;
  res.setHeader('Location', `${AUTH_URL}?${params.toString()}`);
  res.end();
}

/** 回调：校验 state → code 换 token → 拉用户基础信息 → 建会话 */
export async function callback(req, res) {
  const url = new URL(req.url, 'http://localhost');
  // 实测回调参数为 authorization_code；兼容旧文档里的 code。
  const code = url.searchParams.get('authorization_code') || url.searchParams.get('code') || '';
  const state = url.searchParams.get('state') || '';
  const cookieState = (req.headers?.cookie || '')
    .split(';').map(s => s.trim()).find(s => s.startsWith('zhihu_state='))?.slice(12) || '';

  if (!code) return json(res, 400, { error: 'NO_CODE' });
  // 实测知乎不回传 state；带了才校验，未带不阻断登录。
  if (state && state !== cookieState) return json(res, 400, { error: 'STATE_MISMATCH' });

  try {
    const form = new URLSearchParams();
    form.set('app_id', APP_ID);
    form.set('app_key', APP_KEY);
    form.set('grant_type', 'authorization_code');
    form.set('redirect_uri', REDIRECT_URI);
    form.set('code', code);
    const tokenRes = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const tokenData = await tokenRes.json();
    const token = tokenData.access_token || tokenData.token || tokenData.data?.access_token;
    if (!token) return json(res, 401, { error: 'TOKEN_EXCHANGE_FAILED', detail: tokenData.message || tokenData.data || '' });

    const profileRes = await fetch(PROFILE_URL, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const profile = await profileRes.json();
    const uid = profile.uid ?? profile.data?.uid;
    if (!uid) return json(res, 401, { error: 'PROFILE_INVALID' });

    // uid 是 int64，必须无损：以字符串保存，绝不先转 Number
    const safeProfile = {
      uid: String(uid),
      hashId: profile.hash_id || '',
      name: profile.fullname || '知乎用户',
      avatar: profile.avatar_path || '',
      headline: profile.headline || '',
      description: profile.description || '',
    };

    const sid = rand();
    sessions.set(sid, {
      at: Date.now(),
      token,
      expiresAt: tokenData.expires_in ? Date.now() + Number(tokenData.expires_in) * 1000 : null,
      profile: safeProfile,
    });
    setCookie(res, sid);

    // 回调后跳回前端，不带任何 token
    const front = (process.env.ZHIHU_FRONT_URL || '/').replace(/\/$/, '');
    res.statusCode = 302;
    res.setHeader('Location', `${front}/?zhihu=1`);
    res.end();
  } catch (e) {
    json(res, 500, { error: 'OAUTH_ERROR', message: String(e?.message || e) });
  }
}

/** 当前登录用户 */
export function me(req, res) {
  const s = getSession(req);
  if (!s) return json(res, 200, { loggedIn: false, configured: CONFIGURED });
  json(res, 200, { loggedIn: true, configured: CONFIGURED, profile: s.profile });
}

/** 退出 */
export function logout(req, res) {
  clearSession(req, res);
  json(res, 200, { ok: true });
}

/** 代理知乎开放平台用户数据接口（创作列表/关注/收藏） */
export async function userData(req, res, endpoint, query = {}) {
  const s = getSession(req);
  if (!s) return json(res, 401, { error: 'LOGIN_REQUIRED' });
  if (!ACCESS_SECRET) return json(res, 503, { error: 'ZHIHU_NOT_CONFIGURED' });

  const params = new URLSearchParams(query);
  const url = `https://developer.zhihu.com/api/v1/user/${endpoint}?${params.toString()}`;
  try {
    const r = await fetch(url, {
      headers: {
        Authorization: `Bearer ${ACCESS_SECRET}`,
        'X-OAuth-Token': s.token,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        'Content-Type': 'application/json',
      },
    });
    const data = await r.json();
    json(res, r.status, data);
  } catch (e) {
    json(res, 502, { error: 'ZHIHU_UPSTREAM_ERROR', message: String(e?.message || e) });
  }
}

/** 公共能力代理（热榜/搜索/全网搜索/直答） */
export async function publicApi(req, res, kind, query) {
  if (!ACCESS_SECRET) return json(res, 503, { error: 'ZHIHU_NOT_CONFIGURED' });
  const pathMap = {
    hot: '/api/v1/hot',
    search: '/api/v1/search/zhihu',
    global: '/api/v1/search/global',
    answer: '/api/v1/answer',
  };
  const path = pathMap[kind];
  if (!path) return json(res, 400, { error: 'UNKNOWN_KIND' });
  const params = new URLSearchParams(query);
  try {
    const r = await fetch(`https://developer.zhihu.com${path}?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${ACCESS_SECRET}`,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        'Content-Type': 'application/json',
      },
    });
    const data = await r.json();
    json(res, r.status, data);
  } catch (e) {
    json(res, 502, { error: 'ZHIHU_UPSTREAM_ERROR', message: String(e?.message || e) });
  }
}
