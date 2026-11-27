// =============================================================
// wish.js —— 热望之灵·焰的「星愿·行动养成」数据层（深版）
// 四层：
//   1) 星愿：主动许下「想做但还没做的事」，状态 愿望→进行中→完成
//   2) 行动推进：焰主动推你，累积「行动值」
//   3) 星愿图鉴：完成的星愿变恒星，集齐解锁称号
//   4) 热望之火：焰读你的星愿/行动，生成「你的热望是什么」的深度解读（无终点）
// =============================================================
import { loadGalaxy } from './galaxyStore.js';
import { DOMAINS, DOMAIN_KEYS } from './galaxy.js';
import { makeStore } from './storage.js';

const KEY = 'cgc.wish.v1';

const DEFAULT = () => ({
  wishes: [],     // [{ id, name, why, status:'pending'|'doing'|'done', createdAt, doneAt, steps }]
  steps: 0,       // 累计行动步数（每次推进 +1）
  title: '',      // 当前称号（行动派/追光者…）
  lastPushAt: 0,  // 上次焰推你的时间
});

const { read, write } = makeStore(KEY, DEFAULT);

// —— 称号（完成星愿数量解锁）——
export const WISH_TITLES = [
  { min: 0, name: '许愿者', hex: '#9ca3af', desc: '敢想，就已经开始了' },
  { min: 1, name: '行动派', hex: '#ffc46b', desc: '把第一个愿望，变成了真的' },
  { min: 3, name: '追光者', hex: '#ffd27f', desc: '你追的，不止是愿望，是自己' },
  { min: 6, name: '点星人', hex: '#ffe3b8', desc: '你点亮了一个又一个夜空' },
];
export function wishTitle(doneCount) {
  let t = WISH_TITLES[0];
  for (const x of WISH_TITLES) if (doneCount >= x.min) t = x;
  return t;
}

// 许愿
export function makeWish(name, why) {
  const o = read();
  const w = {
    id: 'w_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: (name || '').trim(),
    why: (why || '').trim(),
    status: 'pending',
    createdAt: Date.now(),
    doneAt: 0,
    steps: 0,
    checklist: [],   // 真实步骤 [{ id, text, done }]
    due: '',         // 可选截止日期 YYYY-MM-DD
  };
  o.wishes.unshift(w);
  write(o);
  return w;
}

// 开始一个愿望（pending -> doing）
export function startWish(id) {
  const o = read();
  const w = o.wishes.find((x) => x.id === id);
  if (w && w.status === 'pending') { w.status = 'doing'; write(o); }
  return o;
}

// 推进一步（焰推你行动）
export function pushStep(id) {
  const o = read();
  const w = o.wishes.find((x) => x.id === id);
  if (w && w.status !== 'done') {
    w.steps += 1;
    o.steps += 1;
    if (w.status === 'pending') w.status = 'doing';
    write(o);
  }
  return o;
}

// 完成一个愿望（doing -> done），并点亮为恒星（融合进 galaxy）
export function completeWish(id) {
  const o = read();
  const w = o.wishes.find((x) => x.id === id);
  if (!w || w.status === 'done') return o;
  w.status = 'done';
  w.doneAt = Date.now();
  write(o);

  // 融合：完成的星愿点亮成一颗「恒星」（写进 galaxy.stars）
  const g = loadGalaxy();
  g.stars.unshift({
    id: 'st_wish_' + w.id,
    name: w.name,
    domain: 'Vocation',
    at: Date.now(),
    origin: w.why || `我许下的愿望：${w.name}`,
    emotion: 'happy',
    chapters: [],
    links: [],
    fromWish: true,
  });
  if (g.stars.length > 200) g.stars.length = 200;
  // 点亮热望星域
  g.domains.Vocation = Math.max(0, Math.min(120, (g.domains.Vocation || 0) + 12));
  return o;
}

// 删除一个愿望（未完成的）
export function removeWish(id) {
  const o = read();
  o.wishes = o.wishes.filter((x) => x.id !== id);
  write(o);
  return o;
}

// 焰的完整状态
export function wishState() {
  const o = read();
  const doneCount = o.wishes.filter((w) => w.status === 'done').length;
  const doingCount = o.wishes.filter((w) => w.status === 'doing').length;
  const pendingCount = o.wishes.filter((w) => w.status === 'pending').length;
  const title = wishTitle(doneCount);
  const nextTitle = WISH_TITLES.find((x) => x.min > doneCount) || null;
  return {
    wishes: o.wishes,
    steps: o.steps,
    doneCount,
    doingCount,
    pendingCount,
    title,
    nextTitle,
  };
}

// 焰主动推你的话（根据最早的未完成星愿）
export function pushLine() {
  const st = wishState();
  const active = st.wishes.find((w) => w.status !== 'done');
  if (!active) return null;
  const days = Math.floor((Date.now() - active.createdAt) / 86400000);
  if (active.status === 'pending') {
    return { id: active.id, text: `你许的「${active.name}」还没开始。别想太多，今天就迈第一步。`, action: '开始' };
  }
  return { id: active.id, text: `「${active.name}」${days > 0 ? `已经 ${days} 天了` : '还热着呢'}，今天往前推一点？`, action: '推一步' };
}

// 热望之火（无终点主线）：焰读你的星愿/行动，生成的深度解读
export function fireInsight() {
  const st = wishState();
  const n = st.doneCount;
  const lines = [
    '你还没许下第一个星愿。别怕，焰在这里，等你心里那个「想」字冒出来。',
    '你点亮了第一个愿望。看，想做的事，是能变成真的。',
    `你已经点亮 ${n} 个愿望了。你的热望，不是一时上头，是一点一点攒出来的火光。`,
    `${n} 个愿望。焰看懂了：你真正想要的，不是某一件事，是「那个敢去做的自己」。`,
    `你的热望已经烧成一片了。焰只想说：你追的从来不是愿望，是你自己。`,
  ];
  const depth = n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4;
  return {
    doneCount: n,
    title: st.title.name,
    text: lines[Math.min(depth, lines.length - 1)],
  };
}

// =============================================================
// ★ 产品化改造：真实步骤 + 今日行动（替代空洞的「推一步」计数）
// =============================================================

function ensureChecklist(w) {
  if (!Array.isArray(w.checklist)) w.checklist = [];
  return w.checklist;
}

export function addStep(wishId, text) {
  const o = read();
  const w = o.wishes.find((x) => x.id === wishId);
  if (!w || !String(text || '').trim()) return o;
  ensureChecklist(w).push({
    id: 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
    text: String(text).trim(),
    done: false,
  });
  write(o);
  return o;
}

export function toggleStep(wishId, stepId) {
  const o = read();
  const w = o.wishes.find((x) => x.id === wishId);
  if (!w) return o;
  const s = ensureChecklist(w).find((x) => x.id === stepId);
  if (s) {
    s.done = !s.done;
    if (s.done && w.status === 'pending') w.status = 'doing';
    o.steps = (o.steps || 0) + (s.done ? 1 : -1);
    write(o);
  }
  return o;
}

export function removeStep(wishId, stepId) {
  const o = read();
  const w = o.wishes.find((x) => x.id === wishId);
  if (!w) return o;
  w.checklist = ensureChecklist(w).filter((x) => x.id !== stepId);
  write(o);
  return o;
}

export function setWishDue(wishId, due) {
  const o = read();
  const w = o.wishes.find((x) => x.id === wishId);
  if (w) { w.due = due || ''; write(o); }
  return o;
}

// 单个目标的真实进度（基于步骤完成率）
export function goalProgress(w) {
  const list = ensureChecklist(w);
  if (!list.length) return { total: 0, done: 0, pct: 0 };
  const done = list.filter((s) => s.done).length;
  return { total: list.length, done, pct: Math.round((done / list.length) * 100) };
}

// 今日行动：从进行中的目标里取第一个未完成步骤
export function todayActions() {
  const o = read();
  const actions = [];
  for (const w of o.wishes) {
    if (w.status === 'done') continue;
    const next = ensureChecklist(w).find((s) => !s.done);
    if (next) actions.push({ wishId: w.id, wishName: w.name, stepId: next.id, text: next.text });
  }
  return actions;
}

// 完成复盘（写一句话）
export function reviewWish(wishId, text) {
  const o = read();
  const w = o.wishes.find((x) => x.id === wishId);
  if (w) { w.review = String(text || '').slice(0, 200); write(o); }
  return o;
}

// 焰的问候（随称号进化）
export function fireLine() {
  const ins = fireInsight();
  const push = pushLine();
  if (push) return push.text;
  if (ins.doneCount === 0) return '心里那件一直想做又没动的事，别再拖了——说出来，我帮你盯着。';
  return `「${ins.title}」——这个称号，是你自己挣来的。`;
}
