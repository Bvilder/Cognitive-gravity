'use strict';
// =============================================================
// 心引力 · 知乎 OAuth / 开放平台 云函数（腾讯云 CloudBase）
// 通过 HTTP 网关暴露 /api/auth-* 与 /api/zhihu-* 六个路由。
//
// 与 Vercel 版 api/*.js 的区别：
//   1. 无进程内 session Map —— 云函数多实例下不可靠。
//      改为「服务端加密的无状态会话」：token 内容含知乎 access_token，
//      但用 ACCESS_SECRET 派生的 AES-256-GCM 密钥加密，浏览器只持有一段密文，
//      既保持无状态，又不让浏览器接触明文 Token。
//   2. state 同样自签名（HMAC + 时间戳），无需服务端存储，防 CSRF。
//   3. CORS 显式放行 Authorization 头，供前端 Bearer 调用。
// =============================================================

const crypto = require('crypto');

// 环境变量常因控制台复制粘贴带入空白/Tab，统一 trim 后再使用。
const APP_ID = String(process.env.ZHIHU_OAUTH_APP_ID || '').trim();
const APP_KEY = String(process.env.ZHIHU_OAUTH_APP_KEY || '').trim();
const REDIRECT_URI = String(process.env.ZHIHU_OAUTH_REDIRECT_URI || '').trim();
const ACCESS_SECRET = String(process.env.ZHIHU_ACCESS_SECRET || '').trim();
const FRONT_URL = (String(process.env.ZHIHU_FRONT_URL || '/').trim() || '/').replace(/\/$/, '');

// OAuth 登录只需要前三项；Access Secret 仅「授权即入驻」读列表时才需要，
// 因此不应阻塞登录。会话加密密钥独立取 SESSION_SECRET，未配则用 Access Secret 兜底。
const SESSION_SECRET = process.env.SESSION_SECRET || ACCESS_SECRET || 'xinyinli-session-key';
const CONFIGURED = !!(APP_ID && APP_KEY && REDIRECT_URI);
const KEY = crypto.createHash('sha256').update(SESSION_SECRET).digest();

const AUTH_URL = 'https://openapi.zhihu.com/authorize';
const TOKEN_URL = 'https://openapi.zhihu.com/access_token';
const PROFILE_URL = 'https://openapi.zhihu.com/user';
const DEV_BASE = 'https://developer.zhihu.com/api/v1';
const SESSION_TTL = 7 * 24 * 3600 * 1000;

// ---------- 加密会话 ----------
function seal(obj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
}

function open(token) {
  try {
    const [iv, tag, enc] = String(token).split('.').map(s => Buffer.from(s, 'base64url'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

function hmac(data) {
  return crypto.createHmac('sha256', KEY).update(data).digest('base64url');
}

function makeState() {
  const raw = `${Date.now()}.${crypto.randomBytes(12).toString('base64url')}`;
  return `${raw}.${hmac(raw)}`;
}

function verifyState(state) {
  const parts = String(state || '').split('.');
  if (parts.length !== 3) return false;
  const [ts, nonce, sig] = parts;
  if (Math.abs(Date.now() - Number(ts)) > 10 * 60 * 1000) return false;
  return hmac(`${ts}.${nonce}`) === sig;
}

// ---------- HTTP 网关事件适配 ----------
function lowerHeaders(headers) {
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) out[k.toLowerCase()] = v;
  return out;
}

function getEventPath(event) {
  // CloudBase 网关 event 形态不固定，按优先级从多个字段里挖真实路径。
  const candidates = [
    event.path,
    event.requestContext?.path,
    event.requestContext?.http?.path,
    event.context?.path,
    event.rawPath,
    event.url,
    event.requestContext?.requestUri,
  ];
  for (const raw of candidates) {
    if (typeof raw !== 'string' || !raw.startsWith('/')) continue;
    let p = raw.split('?')[0].replace(/\/$/, '') || '';
    if (!p || p === '/') continue;
    if (!p.startsWith('/api/') && /^\/(auth-|zhihu-)/.test(p)) p = `/api${p}`;
    return p;
  }
  return '/';
}

function getQuery(event) {
  // 官方 HTTP 事件字段为 queryStringParameters，兼容部分网关的 queryString。
  const raw = event.queryStringParameters || event.queryString || {};
  if (typeof raw === 'string') return Object.fromEntries(new URLSearchParams(raw));
  const q = raw || {};
  const out = {};
  for (const [k, v] of Object.entries(q || {})) {
    out[k] = Array.isArray(v) ? v[v.length - 1] : v;
  }
  return out;
}

function getBearer(event) {
  const auth = lowerHeaders(event.headers).authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  return m ? m[1].trim() : '';
}

function corsHeaders(event) {
  const origin = lowerHeaders(event.headers).origin || '';
  // 优先回显配置的前端源（去掉路径），未配置时回显请求源，都没有才用通配。
  let allow = origin || '*';
  if (FRONT_URL && FRONT_URL !== '/') {
    const m = /^(https?:\/\/[^/]+)/i.exec(FRONT_URL);
    if (m) allow = m[1];
  }
  const h = {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization,Content-Type',
    'Access-Control-Max-Age': '86400',
  };
  if (allow !== '*') h['Access-Control-Allow-Credentials'] = 'true';
  return h;
}

function reply(event, statusCode, data, extra = {}) {
  return {
    statusCode,
    headers: {
      ...corsHeaders(event),
      'Content-Type': 'application/json; charset=utf-8',
      ...extra,
    },
    body: JSON.stringify(data),
  };
}

// CloudBase HTTP 云函数网关对 302 + Location 处理有兼容问题（DATA_PLANE_INVALID_REQUEST），
// 因此不用 302：授权入口返回 JSON 由前端跳转；回调返回 HTML 由浏览器自动跳转。
function htmlRedirect(location) {
  const safe = String(location).replace(/</g, '&lt;');
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
    body: `<!doctype html><html><head><meta charset="utf-8"><title>正在进入心引力…</title></head><body style="font-family:sans-serif;text-align:center;padding:40px;color:#333"><p>授权成功，正在回到星球…</p><script>location.replace(${JSON.stringify(location)})</script><noscript><a href="${safe}">点此继续</a></noscript></body></html>`,
  };
}

function sessionFrom(event) {
  const raw = getBearer(event);
  if (!raw) return null;
  const s = open(raw);
  if (!s || (s.expiresAt && Date.now() > s.expiresAt)) return null;
  return s;
}

// ---------- 路由 ----------
function startAuth(event) {
  if (!CONFIGURED) return reply(event, 503, { error: 'ZHIHU_NOT_CONFIGURED', message: '知乎凭证未配置' });
  const state = makeState();
  const params = new URLSearchParams({
    app_id: APP_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    state,
  });
  // 返回授权 URL，由前端执行 location.href，绕开网关 302 兼容问题。
  return reply(event, 200, { url: `${AUTH_URL}?${params.toString()}` });
}

async function callback(event) {
  const q = getQuery(event);
  // 实测回调参数为 authorization_code；兼容旧文档里的 code。
  const code = q.authorization_code || q.code || '';
  if (!code) return reply(event, 400, { error: 'NO_CODE' });
  // 实测知乎不回传 state；带了则校验，未带则放行（不可因此阻断登录）。
  const state = q.state || '';
  if (state && !verifyState(state)) return reply(event, 400, { error: 'STATE_MISMATCH' });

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
    // code:20000 是知乎的成功码，不能当错误处理
    const token = tokenData.access_token || tokenData.token || tokenData.data?.access_token;
    if (!token) return reply(event, 401, { error: 'TOKEN_EXCHANGE_FAILED', detail: tokenData.message || tokenData.data || '' });

    const profileRes = await fetch(PROFILE_URL, { headers: { Authorization: `Bearer ${token}` } });
    const profile = await profileRes.json();
    const uid = profile.uid ?? profile.data?.uid;
    if (!uid) return reply(event, 401, { error: 'PROFILE_INVALID' });

    // uid 是 int64，必须无损：以字符串保存，绝不先转 Number
    const safeProfile = {
      uid: String(uid),
      hashId: profile.hash_id || '',
      name: profile.fullname || '知乎用户',
      avatar: profile.avatar_path || '',
      headline: profile.headline || '',
      description: profile.description || '',
    };
    const expiresAt = tokenData.expires_in
      ? Date.now() + Number(tokenData.expires_in) * 1000
      : Date.now() + SESSION_TTL;
    const session = seal({ token, expiresAt, profile: safeProfile });

    // token 放 URL fragment：不经网关、不进日志；前端读取后立即清除。
    const front = FRONT_URL && FRONT_URL !== '/' ? FRONT_URL : '/';
    return htmlRedirect(`${front}/#zhihu_session=${encodeURIComponent(session)}`);
  } catch (e) {
    return reply(event, 500, { error: 'OAUTH_ERROR', message: String(e?.message || e) });
  }
}

function me(event) {
  const s = sessionFrom(event);
  if (!s) return reply(event, 200, { loggedIn: false, configured: CONFIGURED });
  return reply(event, 200, { loggedIn: true, configured: CONFIGURED, profile: s.profile });
}

function logout(event) {
  // 无状态会话：由前端清除本地密文即可，服务端无需撤销。
  return reply(event, 200, { ok: true });
}

async function userData(event, endpoint, query) {
  const s = sessionFrom(event);
  if (!s) return reply(event, 401, { error: 'LOGIN_REQUIRED' });
  if (!ACCESS_SECRET) return reply(event, 503, { error: 'ZHIHU_NOT_CONFIGURED' });

  const params = new URLSearchParams(query);
  const url = `${DEV_BASE}/user/${endpoint}?${params.toString()}`;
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
    return reply(event, r.status, data);
  } catch (e) {
    return reply(event, 502, { error: 'ZHIHU_UPSTREAM_ERROR', message: String(e?.message || e) });
  }
}

// 官方 HTTP 接口：https://developer.zhihu.com/api/v1/content/{hot_list,zhihu_search,global_search}
// 直答是独立的 POST /v1/chat/completions，走 aiChat 之外的专用分支。
const PUBLIC_PATHS = {
  hot: '/content/hot_list',
  search: '/content/zhihu_search',
  global: '/content/global_search',
};

// 官方 Query 用首字母大写；前端传的是小写，这里做映射。
const QUERY_KEYS = {
  hot: { limit: 'Limit' },
  search: { query: 'Query', count: 'Count', offset: 'Offset', searchDb: 'SearchDb' },
  global: { query: 'Query', count: 'Count', offset: 'Offset', searchDb: 'SearchDb' },
};

// 知乎直答：POST https://developer.zhihu.com/v1/chat/completions
// 用 Access Secret Bearer 鉴权，模型档位 zhida-fast-1p5（快速、省钱）。
async function zhihuAnswer(event, query) {
  if (!ACCESS_SECRET) return reply(event, 503, { error: 'ZHIHU_NOT_CONFIGURED' });
  let body = {};
  try {
    body = typeof event.body === 'string' ? JSON.parse(event.body) : (event.body || {});
  } catch {}
  const question = String(query.query || body.query || '').slice(0, 300);
  if (!question) return reply(event, 400, { error: 'NO_QUESTION' });

  try {
    const r = await fetch('https://developer.zhihu.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ACCESS_SECRET}`,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'zhida-fast-1p5',
        messages: [{ role: 'user', content: question }],
        stream: false,
      }),
    });
    const data = await r.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return reply(event, r.status, { answer: text, raw: data });
  } catch (e) {
    return reply(event, 502, { error: 'ZHIHU_ANSWER_ERROR', message: String(e?.message || e) });
  }
}

async function publicApi(event, kind, query) {
  if (!ACCESS_SECRET) return reply(event, 503, { error: 'ZHIHU_NOT_CONFIGURED' });
  const path = PUBLIC_PATHS[kind];
  if (!path) return reply(event, 400, { error: 'UNKNOWN_KIND' });
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    params.set(QUERY_KEYS[kind]?.[k] || k, String(v));
  }
  try {
    const r = await fetch(`${DEV_BASE}${path}?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${ACCESS_SECRET}`,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        'Content-Type': 'application/json',
      },
    });
    const data = await r.json();
    return reply(event, r.status, data);
  } catch (e) {
    return reply(event, 502, { error: 'ZHIHU_UPSTREAM_ERROR', message: String(e?.message || e) });
  }
}

const USER_ALLOW = new Set([
  'contents',
  'followees',
  'favorites/recent',
  'favorites/lists',
  'favorites/items',
]);

// ---------- AI 代理 ----------
// TokenHub 不允许浏览器直连（CORS），由云函数服务端转发。
// key 从云函数环境变量 VITE_AI_KEY 读取，前端不再暴露。
const AI_KEY = String(process.env.VITE_AI_KEY || '').trim();
const AI_BASE = 'https://tokenhub.tencentmaas.com/v1';
const AI_MODEL = 'deepseek/deepseek-flash';

async function aiChat(event) {
  if (!AI_KEY) return reply(event, 503, { error: 'AI_NOT_CONFIGURED' });
  let body = {};
  try {
    body = typeof event.body === 'string' ? JSON.parse(event.body) : (event.body || {});
  } catch {
    return reply(event, 400, { error: 'INVALID_BODY' });
  }
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) return reply(event, 400, { error: 'NO_MESSAGES' });

  try {
    const r = await fetch(`${AI_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${AI_KEY}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages,
        temperature: body.temperature ?? 0.95,
        top_p: body.top_p ?? 0.95,
        max_tokens: body.max_tokens ?? 700,
      }),
    });
    const text = await r.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
    // 上游返回非 JSON（网络/网关错误页）时透传，让前端能识别失败
    if (!payload || !payload.choices) {
      return {
        statusCode: r.status,
        headers: { ...corsHeaders(event), 'Content-Type': 'application/json; charset=utf-8' },
        body: text,
      };
    }
    // 模型自由输出纯文本时，包装成前端 parseReply 能识别的 JSON 结构
    const msg = payload.choices[0]?.message || {};
    let content = msg.content || '';
    if (content && !/"text"\s*:/.test(content)) {
      const escaped = JSON.stringify(content);
      content = `{"text":${escaped},"emotion":"neutral","intensity":0.5}`;
      payload.choices[0].message.content = content;
    }
    return {
      statusCode: r.status,
      headers: { ...corsHeaders(event), 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    };
  } catch (e) {
    return reply(event, 502, { error: 'AI_UPSTREAM_ERROR', message: String(e?.message || e) });
  }
}

// ---------- 云函数入口 ----------
exports.main = async (event = {}) => {
  const method = String(event.httpMethod || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders(event), body: '' };
  }

  const path = getEventPath(event);
  const query = getQuery(event);

  if (path === '/api/auth-zhihu') return startAuth(event);
  if (path === '/api/auth-callback') return callback(event);
  if (path === '/api/auth-me') return me(event);
  if (path === '/api/auth-logout') return logout(event);

  if (path === '/api/llm/chat/completions') {
    if (method !== 'POST') return reply(event, 405, { error: 'METHOD_NOT_ALLOWED' });
    return aiChat(event);
  }

  if (path === '/api/zhihu-public') {
    if (query.kind === 'answer') return zhihuAnswer(event, query);
    if (method !== 'GET') return reply(event, 405, { error: 'METHOD_NOT_ALLOWED' });
    return publicApi(event, query.kind || '', query);
  }

  if (path === '/api/zhihu-user') {
    if (method !== 'GET') return reply(event, 405, { error: 'METHOD_NOT_ALLOWED' });
    const endpoint = query.endpoint || '';
    if (!USER_ALLOW.has(endpoint)) return reply(event, 400, { error: 'INVALID_ENDPOINT' });
    const rest = { ...query };
    delete rest.endpoint;
    return userData(event, endpoint, rest);
  }

  return reply(event, 404, { error: 'NOT_FOUND', path });
};
