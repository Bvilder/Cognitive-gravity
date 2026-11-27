// =============================================================
// memory.js —— 陪伴伙伴的轻记忆（localStorage）
// 记住：用户昵称 / 伙伴名字 / 最近话题 / 情绪轨迹 / 重要的话。
// 这是「它记得你」的地基；真 AI 接入后作为上下文注入。
// =============================================================
const KEY = 'cgc.memory.v1';
let mem = null;

const DEFAULT = () => ({
  userName: '',           // 用户昵称（它怎么称呼你）
  companionName: '小星',   // 伙伴名字
  topics: [],             // 最近聊过的话题 [{text, emotion, at}]
  moods: [],              // 情绪轨迹 [{emotion, at}]
  pinned: [],             // 用户/伙伴标记为重要的话
  lastSeenAt: 0,          // 上次来访
  firstMetAt: 0,          // 初次相遇
});

function read() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const o = raw ? JSON.parse(raw) : null;
    return o ? { ...DEFAULT(), ...o } : DEFAULT();
  } catch {
    return mem || DEFAULT();
  }
}
function write(o) {
  mem = o;
  try { window.localStorage.setItem(KEY, JSON.stringify(o)); } catch {}
  return o;
}

export function loadMemory() {
  return read();
}
export function isMet() {
  return !!read().firstMetAt;
}
export function meet({ userName, companionName }) {
  const m = read();
  m.userName = (userName || '').trim();
  if (companionName) m.companionName = companionName.trim();
  m.firstMetAt = Date.now();
  m.lastSeenAt = Date.now();
  return write(m);
}
export function recordTurn({ text, emotion }) {
  const m = read();
  if (text) m.topics.unshift({ text: text.slice(0, 40), emotion, at: Date.now() });
  if (m.topics.length > 30) m.topics.length = 30;
  if (emotion) m.moods.unshift({ emotion, at: Date.now() });
  if (m.moods.length > 60) m.moods.length = 60;
  m.lastSeenAt = Date.now();
  return write(m);
}
export function pin(text) {
  const m = read();
  m.pinned.unshift({ text, at: Date.now() });
  if (m.pinned.length > 20) m.pinned.length = 20;
  return write(m);
}
export function lastTopic() {
  return read().topics[0]?.text || '';
}
// 距上次来访的天数（用于"主动惦记"）
export function daysSinceLastSeen() {
  const m = read();
  if (!m.lastSeenAt) return 0;
  return Math.floor((Date.now() - m.lastSeenAt) / 86400000);
}
