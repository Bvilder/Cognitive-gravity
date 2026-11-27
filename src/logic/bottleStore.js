// =============================================================
// bottleStore.js —— 漂流瓶（A+B：情绪标签 + 漂流光年 + 主动打捞 + 共鸣回应）
// 数据：{ sent:[{id,text,emotion,sentAt}], received:[{id,text,emotion,drift,at,replied}] }
// 本地 mock：收到的瓶子来自按情绪匹配的文案池，带随机漂流光年。
// =============================================================

const KEY = 'cgc.bottles.v2';

export const BOTTLE_EMOTIONS = [
  { id: 'happy', label: '开心', hex: '#ffd27f', rgb: '255,210,127' },
  { id: 'sad', label: '难过', hex: '#8fb3ff', rgb: '143,179,255' },
  { id: 'anxious', label: '焦虑', hex: '#ff6b73', rgb: '255,107,115' },
  { id: 'lonely', label: '孤独', hex: '#b0a0ff', rgb: '176,160,255' },
  { id: 'encourage', label: '鼓励', hex: '#55e3bf', rgb: '85,227,191' },
];

export function emotionById(id) {
  return BOTTLE_EMOTIONS.find((e) => e.id === id) || BOTTLE_EMOTIONS[4];
}

const INCOMING_POOL = {
  happy: [
    '今天终于把拖了很久的事做完了，开心到想转圈。',
    '收到一句久违的夸奖，原来我也值得。',
    '想通了一个纠结很久的问题，心里一下子亮了。',
  ],
  sad: [
    '成年人崩溃总是悄无声息，但我撑过来了。',
    '今天很难，但我还在。',
    '哭了一场之后，反而轻松了一点。',
  ],
  anxious: [
    'deadline 压得我喘不过气，把清单写下来后，焦虑少了一半。',
    '我也在深夜反复担心明天，后来发现先睡一觉最重要。',
    '原来「开始」才是最难的，开始之后就不慌了。',
  ],
  lonely: [
    '一个人待久了会怕，但我慢慢学会了和自己相处。',
    '陌生的你，今晚我也在亮着，你不孤单。',
    '给老朋友发了条消息，他秒回，我莫名想哭。',
  ],
  encourage: [
    '熬过这阵子就好了，我上次就是这么过来的。',
    '你不必一次做到最好，先迈一小步就很好。',
    '把大任务拆到 25 分钟，第一步迈出去就不慌了。',
    '陌生的人，愿你今晚睡个好觉。',
  ],
};

const DEFAULT = () => ({ sent: [], received: [] });

function read() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const o = raw ? JSON.parse(raw) : null;
    return o ? { ...DEFAULT(), ...o } : DEFAULT();
  } catch {
    return DEFAULT();
  }
}
function write(o) {
  try { window.localStorage.setItem(KEY, JSON.stringify(o)); } catch {}
  return o;
}

export function loadBottles() {
  return read();
}

// 发送漂流瓶
export function sendBottle({ text, emotion, type = 'normal', topic = null, discussions = [] }) {
  const o = read();
  const b = {
    id: 'b_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    text: String(text || '').slice(0, 200),
    emotion: emotion || 'encourage',
    type: type === 'hot' ? 'hot' : 'normal',
    topic: topic ? { ...topic } : null,
    discussions: Array.isArray(discussions) ? discussions.slice(0, 3) : [],
    sentAt: Date.now(),
    replyAt: Date.now() + (30 + Math.random() * 30) * 1000, // 30~60 秒后收到回信
    replied: false,
    replyPending: false,
  };
  o.sent.unshift(b);
  if (o.sent.length > 100) o.sent.length = 100;
  write(o);
  return b;
}

// 漂流光年：基于发送时间累计（每分钟 0.5 光年，演示友好）
export function driftLightYears(bottle) {
  const mins = Math.max(0, (Date.now() - (bottle?.sentAt || Date.now())) / 60000);
  return mins * 0.5;
}

// 打捞：收到一个瓶子（带随机漂流光年）
export function fishBottle(emotionHint, topic = null) {
  const o = read();
  const has = emotionHint && INCOMING_POOL[emotionHint];
  const emotion = has ? emotionHint : BOTTLE_EMOTIONS[Math.floor(Math.random() * BOTTLE_EMOTIONS.length)].id;
  const pool = INCOMING_POOL[emotion] || INCOMING_POOL.encourage;
  const rawText = pool[Math.floor(Math.random() * pool.length)];
  const text = topic
    ? `今天捞到一个热搜话题：\n${topic.title}\n${topic.summary ? `\n${topic.summary}` : ''}\n\n你对这件事怎么看？`
    : rawText;
  const b = {
    id: 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    text,
    emotion: topic ? 'encourage' : emotion,
    type: topic ? 'hot' : 'normal',
    topic: topic ? { ...topic } : null,
    drift: (0.5 + Math.random() * 25).toFixed(1),
    at: Date.now(),
    replied: false,
  };
  o.received.unshift(b);
  if (o.received.length > 100) o.received.length = 100;
  write(o);
  return b;
}

// 回应「我也一样」：标记已回应，并飞出一只回应瓶
export function replyBottle(bottleId, replyText) {
  const o = read();
  const r = o.received.find((b) => b.id === bottleId);
  if (r) r.replied = true;
  const sent = {
    id: 'b_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    text: replyText || '我也一样。谢谢你，陌生人。',
    emotion: r ? r.emotion : 'encourage',
    sentAt: Date.now(),
  };
  o.sent.unshift(sent);
  if (o.sent.length > 100) o.sent.length = 100;
  write(o);
  return sent;
}

// 回信池：远方的人捞到你的瓶子后的回应（按情绪）
const REPLY_POOL = {
  happy: ['看到你的开心，我也跟着笑了。', '替你高兴，陌生人！'],
  sad: ['我捞到了你的瓶子。想告诉你，会好起来的。', '你的难过我懂，抱抱你。'],
  anxious: ['别怕，我上次也是这么熬过来的。', '先深呼吸，你已经很棒了。'],
  lonely: ['我也在。今晚你并不孤单。', '收到你的瓶子了，我在远处陪着你。'],
  encourage: ['谢谢你，你的话刚好是我需要的。', '收到了，这份鼓励我收下了。'],
};

// 检查到期的瓶子，生成回信；返回本次新收到的回信数组
export function checkReplies() {
  const o = read();
  const now = Date.now();
  const newReplies = [];
  for (const s of o.sent) {
    if (s.replied) continue;
    if (s.replyAt && now >= s.replyAt) {
      s.replied = true;
      const pool = REPLY_POOL[s.emotion] || REPLY_POOL.encourage;
      const r = {
        id: 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        text: pool[Math.floor(Math.random() * pool.length)],
        emotion: s.emotion,
        drift: (0.5 + Math.random() * 25).toFixed(1),
        at: Date.now(),
        replied: false,
        isReply: true, // 标记为「回信」
      };
      o.received.unshift(r);
      if (o.received.length > 100) o.received.length = 100;
      newReplies.push(r);
    }
  }
  if (newReplies.length) write(o);
  return newReplies;
}

// 取出到期的瓶子并标记为 AI 回信处理中，避免重复生成。
export function takeDueSentBottles() {
  const o = read();
  const due = o.sent.filter((s) => !s.replied && !s.replyPending && s.replyAt && Date.now() >= s.replyAt);
  if (due.length) {
    due.forEach((s) => { s.replyPending = true; });
    write(o);
  }
  return due;
}

// 星灵 API 回信落库：对方来信，而不是本地 mock。
export function pushIncomingReply(sentId, text, emotion = 'encourage', source = 'ai') {
  const o = read();
  const s = o.sent.find((b) => b.id === sentId);
  if (!s || s.replied) return null;
  s.replied = true;
  s.replyPending = false;
  const r = {
    id: 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    text: String(text || '').slice(0, 200),
    emotion: emotion || s.emotion || 'encourage',
    drift: (0.5 + Math.random() * 25).toFixed(1),
    at: Date.now(),
    replied: false,
    isReply: true,
    source,
    replyTo: sentId,
  };
  o.received.unshift(r);
  if (o.received.length > 100) o.received.length = 100;
  write(o);
  return r;
}
