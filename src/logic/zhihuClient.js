// =============================================================
// zhihuClient.js —— 知乎四能力适配层
// 优先调用宿主注入的 zhihu-cli 能力；未注入时使用结构化占位数据，
// 保证漂流瓶的交互闭环可以先跑通。
// 注入方式：window.zhihuCLI = { hotList, search, webSearch, directAnswer }
// 三层兜底：后端代理（真实 API）→ 宿主注入 → 结构化占位数据
// =============================================================

const HOT_CACHE_KEY = 'cgc.zhihu.hotCache.v1';
const API_BASE = String(import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

/** 调后端 /api/zhihu-public（CloudBase 网关或同源 /api）；失败返回 null */
async function viaProxy(kind, query = {}) {
  try {
    const params = new URLSearchParams({ kind, ...query });
    const r = await fetch(`${API_BASE}/api/zhihu-public?${params}`);
    if (!r.ok) return null;
    const d = await r.json();
    if (d?.error) return null;
    return d?.Data || d?.data || d?.result || d || null;
  } catch {
    return null;
  }
}
const HOT_TTL = 10 * 60 * 1000;

function cli() {
  if (typeof window === 'undefined') return null;
  return window.zhihuCLI || window.__ZHIHU_SKILLS__ || null;
}

function readCache() {
  try {
    const raw = window.localStorage.getItem(HOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - parsed.at > HOT_TTL) return null;
    return parsed.topics;
  } catch {
    return null;
  }
}

function writeCache(topics) {
  try {
    window.localStorage.setItem(HOT_CACHE_KEY, JSON.stringify({ at: Date.now(), topics }));
  } catch {}
}

const MOCK_HOT_TOPICS = [
  {
    id: 'hot_1',
    title: '年轻人开始流行「低欲望生活」，这是清醒还是逃避？',
    summary: '有人把它看作对消费主义的松绑，也有人担心它会削弱向上的动力。',
    heat: '482 万热度',
    url: 'https://www.zhihu.com/',
  },
  {
    id: 'hot_2',
    title: '为什么越来越多人选择在深夜独自散步？',
    summary: '城市夜行正在成为一种情绪整理方式，背后是年轻人对边界感的需求。',
    heat: '316 万热度',
    url: 'https://www.zhihu.com/',
  },
  {
    id: 'hot_3',
    title: '当代人为什么越来越难建立长期关系？',
    summary: '从社交成本、信任机制到自我表达，这个问题正在被重新讨论。',
    heat: '287 万热度',
    url: 'https://www.zhihu.com/',
  },
  {
    id: 'hot_4',
    title: 'AI 会改变普通人理解知识的方式吗？',
    summary: '当检索和生成合在一起，人们获取答案的路径正在发生变化。',
    heat: '254 万热度',
    url: 'https://www.zhihu.com/',
  },
];

const MOCK_DISCUSSIONS = [
  {
    id: 'disc_1',
    question: '如何评价当代年轻人越来越喜欢独处？',
    author: '一位知乎答主',
    excerpt: '独处不一定是孤僻，它有时只是人在噪音过大的环境里，重新把注意力收回自己身上。',
    votes: 3286,
    comments: 214,
    url: 'https://www.zhihu.com/',
  },
  {
    id: 'disc_2',
    question: '成年人如何消化没有说出口的情绪？',
    author: '心理咨询师 @林一',
    excerpt: '很多情绪不需要马上被解决，被准确地说出来，本身就已经完成了第一步。',
    votes: 1742,
    comments: 96,
    url: 'https://www.zhihu.com/',
  },
  {
    id: 'disc_3',
    question: '为什么我们总在深夜更容易想很多？',
    author: '知乎用户 @晚风',
    excerpt: '白天我们被任务推着走，夜晚才终于有机会面对那些被搁置的问题。',
    votes: 981,
    comments: 58,
    url: 'https://www.zhihu.com/',
  },
];

/** 知乎热榜：100 次/用户/天，前端缓存 10 分钟。 */
export async function fetchHotTopics() {
  const cached = readCache();
  if (cached?.length) return cached;

  // ① 后端代理：知乎开放平台真实热榜
  const proxy = await viaProxy('hot', { limit: 4 });
  if (proxy) {
    const arr = Array.isArray(proxy) ? proxy : (proxy.Items || proxy.items || []);
    const normalized = arr.map((t, i) => ({
      id: t.id || `hot_${i}`,
      title: t.title || t.Title || t.name || '未命名话题',
      summary: t.summary || t.Summary || t.desc || '',
      heat: t.heat || t.hot || t.Hot || '',
      url: t.url || t.Url || 'https://www.zhihu.com/',
    }));
    if (normalized.length) {
      writeCache(normalized);
      return normalized;
    }
  }

  // ② 宿主注入
  const c = cli();
  if (c?.hotList) {
    try {
      const topics = await c.hotList({ limit: 4 });
      const normalized = (topics || []).map((t, i) => ({
        id: t.id || `hot_${i}`,
        title: t.title || t.name || '未命名话题',
        summary: t.summary || t.desc || '',
        heat: t.heat || t.hot || '',
        url: t.url || 'https://www.zhihu.com/',
      }));
      if (normalized.length) {
        writeCache(normalized);
        return normalized;
      }
    } catch {}
  }

  writeCache(MOCK_HOT_TOPICS);
  return MOCK_HOT_TOPICS;
}

/** 知乎搜索：围绕瓶子内容找相关讨论。 */
export async function searchZhihuDiscussions(text, limit = 3) {
  // ① 后端代理：知乎搜索真实讨论
  const proxy = await viaProxy('search', { query: String(text || '').slice(0, 120), limit });
  if (proxy) {
    const arr = Array.isArray(proxy) ? proxy : (proxy.Items || proxy.items || []);
    const normalized = arr.map((d, i) => ({
      id: d.id || `disc_${i}`,
      question: d.title || d.Title || d.question || '相关问题',
      author: d.author || d.AuthorName || '知乎用户',
      excerpt: d.excerpt || d.summary || d.ContentText || '',
      votes: Number(d.votes || d.VoteCount || 0),
      comments: Number(d.comments || d.CommentCount || 0),
      url: d.url || d.Url || 'https://www.zhihu.com/',
    }));
    if (normalized.length) return normalized.slice(0, limit);
  }

  // ② 宿主注入
  const c = cli();
  if (c?.search) {
    try {
      const items = await c.search({ query: String(text || '').slice(0, 120), limit });
      const normalized = (items || []).map((d, i) => ({
        id: d.id || `disc_${i}`,
        question: d.title || d.question || '相关问题',
        author: d.author || '知乎用户',
        excerpt: d.excerpt || d.summary || '',
        votes: Number(d.votes || d.upvote || 0),
        comments: Number(d.comments || 0),
        url: d.url || 'https://www.zhihu.com/',
      }));
      if (normalized.length) return normalized.slice(0, limit);
    } catch {}
  }

  return MOCK_DISCUSSIONS.slice(0, limit);
}

/** 全网搜索：为求真瓶/直答回信补充可溯源材料。 */
export async function searchWebSources(text, limit = 3) {
  // ① 后端代理：全网搜索
  const proxy = await viaProxy('global', { query: String(text || '').slice(0, 160), limit });
  if (proxy) {
    const arr = Array.isArray(proxy) ? proxy : (proxy.Items || proxy.items || []);
    const normalized = arr.map((s, i) => ({
      id: s.id || `web_${i}`,
      title: s.title || s.Title || '相关资料',
      source: s.source || s.Source || '公开网页',
      excerpt: s.excerpt || s.summary || s.ContentText || '',
      time: s.time || s.Time || '',
      url: s.url || s.Url || '',
    }));
    if (normalized.length) return normalized.slice(0, limit);
  }

  // ② 宿主注入
  const c = cli();
  if (c?.webSearch) {
    try {
      const items = await c.webSearch({ query: String(text || '').slice(0, 160), limit });
      return (items || []).map((s, i) => ({
        id: s.id || `web_${i}`,
        title: s.title || '相关资料',
        source: s.source || '公开网页',
        excerpt: s.excerpt || s.summary || '',
        time: s.time || '',
        url: s.url || '',
      }));
    } catch {}
  }

  return [
    {
      id: 'web_1',
      title: '如何在信息过载中判断一个观点是否可靠',
      source: '公开资料',
      excerpt: '看来源、看证据、看反例，比只结论更接近事实。',
      time: '2026',
      url: '',
    },
  ];
}

/** 直答 Agent：如宿主提供，则生成有依据、可溯源的回答。 */
export async function zhihuDirectAnswer(question, context = {}) {
  // ① 后端代理：知乎直答
  const proxy = await viaProxy('answer', { query: String(question || '').slice(0, 300) });
  if (proxy) {
    const text = proxy.answer || proxy.Answer || proxy.text || proxy.content
      || proxy?.raw?.choices?.[0]?.message?.content
      || (typeof proxy === 'string' ? proxy : '');
    if (text) return String(text);
  }

  // ② 宿主注入
  const c = cli();
  if (!c?.directAnswer) return null;
  try {
    return await c.directAnswer({
      question: String(question || '').slice(0, 300),
      context,
    });
  } catch {
    return null;
  }
}
