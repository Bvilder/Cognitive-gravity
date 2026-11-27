// =============================================================
// bodyCare.js —— 活力之灵·眠的「自我照顾」数据层（深版）
// 四条线：
//   1) 元气养成：每次「靠一会儿」累积元气值，升级元气等级（微光→回暖→充盈→满盈）
//   2) 连续照顾：连续天数（温柔版打卡）
//   3) 安眠物语图鉴：收集「休息的意象」，对标考古遗迹品
//   4) 身体语言洞察：眠累积你的身体信号，生成持续深入的洞察（无终点主线）
// =============================================================
import { loadGalaxy } from './galaxyStore.js';
import { DOMAINS, DOMAIN_KEYS } from './galaxy.js';
import { makeStore } from './storage.js';

const KEY = 'cgc.bodycare.v1';

const DEFAULT = () => ({
  rests: [],          // 休息记录 [{ at, kind }]
  lastRestAt: 0,      // 上次真正休息的时间
  vitality: 0,        // 元气值 0~100
  lastCareDay: '',    // 上次照顾自己的「日期」字符串（用于连续天数）
  streak: 0,          // 连续照顾天数
  tales: [],          // 安眠物语图鉴：已解锁的意象 id[]
  bodySignals: [],    // 身体信号累积 [{ word, at }]
});

const { read, write } = makeStore(KEY, DEFAULT);

// —— 元气等级 ——
export const VITAL_LEVELS = [
  { level: 1, min: 0,  name: '微光', hex: '#5b7fa6', desc: '一点将熄未熄的光' },
  { level: 2, min: 30, name: '回暖', hex: '#55e3bf', desc: '身体开始愿意醒来' },
  { level: 3, min: 60, name: '充盈', hex: '#a7f0d6', desc: '慢慢有了力气' },
  { level: 4, min: 90, name: '满盈', hex: '#ffd27f', desc: '元气满满，像晒过太阳' },
];
export function vitalLevel(vitality) {
  let lv = VITAL_LEVELS[0];
  for (const x of VITAL_LEVELS) if (vitality >= x.min) lv = x;
  return lv;
}

// —— 安眠物语图鉴（休息的意象，对标考古遗迹品）——
export const REST_TALES = [
  { id: 'tale_1', name: '晒过的被子', icon: '🛏️', text: '阳光的味道留在被子里，是身体最熟悉的安心。' },
  { id: 'tale_2', name: '一杯温水', icon: '🥤', text: '不烫不凉，正好。身体被照顾，往往从这么小的事开始。' },
  { id: 'tale_3', name: '窗外的一片云', icon: '☁️', text: '什么都不做，只看云。这是你欠了自己很久的空白。' },
  { id: 'tale_4', name: '深呼吸', icon: '🌬️', text: '那一次你终于记得呼吸。肩膀放下的瞬间，世界都轻了。' },
  { id: 'tale_5', name: '没有闹钟的早晨', icon: '🌅', text: '自然醒，是最奢侈的礼物。你值得。' },
  { id: 'tale_6', name: '被暖着的手', icon: '🧣', text: '有人或有一杯热饮，暖着你的手。冷了很久的人，最懂这一刻。' },
  { id: 'tale_7', name: '早睡的一晚', icon: '😴', text: '你在十点前放下手机睡着了。身体记了很久。' },
  { id: 'tale_8', name: '彻底的放松', icon: '🛁', text: '什么都不扛的那个时刻。原来「什么也不做」，也是一种本事。' },
];
export const TALE_SIZE = REST_TALES.length;

// —— 身体信号词库：眠从你说的话里听懂的身体语言 ——
const BODY_SIGNAL_WORDS = [
  { word: '累', signal: '你常说自己「累」，但你很少真的停下来。' },
  { word: '头痛', signal: '头痛反复出现，是身体在替你喊停。' },
  { word: '失眠', signal: '你睡不着，往往是脑子不肯下班，身体跟着遭罪。' },
  { word: '没胃口', signal: '你吃不下东西，通常是心里先堵住了。' },
  { word: '肩膀', signal: '你总说肩膀紧，那是你把太多事扛在了肩上。' },
  { word: '熬夜', signal: '你熬夜熬得很熟练，但身体在一点点透支。' },
];

// 记录一次「靠一会儿」放松：元气+、物语解锁、连续天数+、记录
export function recordRest(kind = 'breathe') {
  const o = read();
  const now = Date.now();
  const today = new Date(now).toDateString();

  o.rests.unshift({ at: now, kind });
  if (o.rests.length > 60) o.rests.length = 60;
  o.lastRestAt = now;

  // 元气值 +（一次放松回充）
  o.vitality = Math.min(100, o.vitality + 12);

  // 连续照顾天数
  if (o.lastCareDay !== today) {
    const yesterday = new Date(now - 86400000).toDateString();
    o.streak = (o.lastCareDay === yesterday) ? o.streak + 1 : 1;
    o.lastCareDay = today;
  }

  // 安眠物语解锁：每次放松，概率解锁一件未获得的意象
  if (o.tales.length < REST_TALES.length && Math.random() < 0.6) {
    const remain = REST_TALES.filter((t) => !o.tales.includes(t.id));
    if (remain.length > 0) {
      const pick = remain[Math.floor(Math.random() * remain.length)];
      o.tales.push(pick.id);
    }
  }

  return write(o);
}

// 记录身体信号（在聊天/情绪里识别到累/头痛等词时调用）
// 返回 { changed, words: [...] }：changed 表示本次是否有新信号被记录
export function recordBodySignal(text) {
  const t = String(text || '');
  const o = read();
  const words = [];
  let changed = false;
  for (const s of BODY_SIGNAL_WORDS) {
    if (t.includes(s.word) && !o.bodySignals.some((x) => x.word === s.word)) {
      o.bodySignals.unshift({ word: s.word, at: Date.now() });
      words.push(s.word);
      changed = true;
    }
  }
  if (changed) write(o);
  return { changed, words };
}

// 活力仪表盘：电量 + 状态
export function bodyState() {
  const g = loadGalaxy();
  const moods = g.moods || [];
  const now = Date.now();
  const DAY = 86400000;
  const recent = moods.filter((m) => now - m.at < DAY);
  let energy = 50;
  for (const m of recent) {
    if (m.emotion === 'tired') energy -= 10;
    else if (m.emotion === 'anxious') energy -= 7;
    else if (m.emotion === 'sad') energy -= 5;
    else if (m.emotion === 'happy') energy += 8;
    else if (m.emotion === 'neutral') energy += 3;
  }
  energy = Math.max(8, Math.min(100, energy));

  let status, hint;
  if (energy < 25) { status = '透支'; hint = '你已经撑太久了，现在最需要的，是停下来。'; }
  else if (energy < 45) { status = '疲惫'; hint = '有点累了，别硬撑。靠一会儿，不丢人。'; }
  else if (energy < 70) { status = '平稳'; hint = '还行，但别等到透支才想起休息。'; }
  else { status = '充盈'; hint = '状态不错，保持住，也要记得偶尔停下来。'; }

  const o = read();
  const lastRestAt = o.lastRestAt || 0;
  const restGapDays = lastRestAt ? Math.floor((now - lastRestAt) / DAY) : null;

  return {
    energy, status, hint,
    lastRestAt, restGapDays,
    restCount: o.rests.length,
    recentTired: recent.filter((m) => m.emotion === 'tired').length,
    dominantTired: recent.filter((m) => m.emotion === 'tired').length >= 2,
  };
}

// 眠的完整状态（能力面板用）
export function bodyCareState() {
  const o = read();
  const s = bodyState();
  const lv = vitalLevel(o.vitality);
  const next = VITAL_LEVELS.find((x) => x.level === lv.level + 1) || null;
  return {
    ...s,
    vitality: o.vitality,
    level: lv,
    nextLevel: next,
    streak: o.streak,
    lastCareDay: o.lastCareDay,
    tales: o.tales,
    taleTotal: TALE_SIZE,
    bodySignals: o.bodySignals,
    rests: o.rests,
  };
}

// 眠式的「问候」文案（随元气等级进化）
export function bodyCareLine() {
  const st = bodyCareState();
  const lv = st.level.level;
  if (st.energy < 25) return '你已经很累了。别扛了，现在躺下，我不会笑你。';
  if (st.energy < 45) return '你的肩膀又紧了，是不是又忘了喝水、忘了吃饭？';
  if (lv === 4) return '满盈的感觉真好，你最近把自己照顾得不错。继续保持。';
  if (lv >= 2) return `你的元气在一点点回来（${st.level.name}）。继续，别停。`;
  if (st.streak >= 2) return `你连着来了 ${st.streak} 天了，我看在眼里。`;
  return '今天也记得，留一点时间给自己。';
}

// =============================================================
// ★ 产品化改造：真实记录模块（替代虚构的元气值/抽卡）
// 身体部位信号 + 睡眠记录 + 今日休息打卡，全部真实数据。
// =============================================================
const RECORD_KEY = 'cgc.bodyrecord.v1';
const recordStore = makeStore(RECORD_KEY, () => ({
  parts: [],   // [{ part, level, at }]
  sleeps: [],  // [{ bed, wake, quality, at }]
  careDays: [], // ['2026-11-22', ...] 真实打卡日期
}));
function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const BODY_PARTS = [
  { id: 'head', label: '头部', icon: 'head' },
  { id: 'neck', label: '肩颈', icon: 'neck' },
  { id: 'stomach', label: '肠胃', icon: 'stomach' },
  { id: 'back', label: '腰背', icon: 'back' },
  { id: 'sleep', label: '睡眠', icon: 'sleep' },
];
export const PART_LEVELS = [
  { id: 'light', label: '轻微', hex: '#55e3bf' },
  { id: 'mid', label: '中等', hex: '#ffd27f' },
  { id: 'heavy', label: '明显', hex: '#ff8f6b' },
];

export function logBodyPart(part, level = 'light') {
  const st = recordStore.read();
  st.parts = st.parts || [];
  st.parts.unshift({ part, level, at: Date.now() });
  if (st.parts.length > 200) st.parts.length = 200;
  recordStore.write(st);
  return st.parts;
}

export function logSleep({ bed, wake, quality }) {
  const st = recordStore.read();
  st.sleeps = st.sleeps || [];
  st.sleeps.unshift({ bed, wake, quality: Number(quality) || 3, at: Date.now() });
  if (st.sleeps.length > 90) st.sleeps.length = 90;
  recordStore.write(st);
  return st.sleeps;
}

export function checkCareToday() {
  const st = recordStore.read();
  st.careDays = st.careDays || [];
  const k = dayKey(Date.now());
  if (!st.careDays.includes(k)) {
    st.careDays.unshift(k);
    recordStore.write(st);
  }
  return st.careDays;
}

// 今日是否已打卡
export function caredToday() {
  return (recordStore.read().careDays || []).includes(dayKey(Date.now()));
}

// 打卡日期列表（真实日期）
export function careDayList() {
  return [...(recordStore.read().careDays || [])];
}

// 连续打卡天数（真实日期）
export function careStreak() {
  const days = [...(recordStore.read().careDays || [])].sort().reverse();
  if (!days.length) return 0;
  let streak = 0;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = 0; i < days.length; i++) {
    const d = new Date(days[i] + 'T00:00:00');
    const expected = new Date(today.getTime() - i * 86400000);
    if (d.toDateString() === expected.toDateString()) streak++;
    else break;
  }
  return streak;
}

// 身体部位统计（最近 30 天，按部位+程度聚合）
export function bodyPartStats() {
  const st = recordStore.read();
  const cutoff = Date.now() - 30 * 86400000;
  const recent = (st.parts || []).filter((p) => p.at >= cutoff);
  const byPart = {};
  for (const p of recent) {
    if (!byPart[p.part]) byPart[p.part] = { count: 0, levels: {} };
    byPart[p.part].count++;
    byPart[p.part].levels[p.level] = (byPart[p.part].levels[p.level] || 0) + 1;
  }
  const list = BODY_PARTS.map((b) => ({
    ...b,
    count: byPart[b.id]?.count || 0,
    dominant: byPart[b.id]
      ? Object.entries(byPart[b.id].levels).sort((a, c) => c[1] - a[1])[0][0]
      : null,
  })).filter((b) => b.count > 0).sort((a, b) => b.count - a.count);
  return { list, total: recent.length };
}

// 睡眠记录（最近 7 天）
export function sleepRecords(days = 7) {
  const st = recordStore.read();
  return (st.sleeps || []).slice(0, days);
}

// 身体语言洞察（无终点主线，随信号累积持续深入）
export function bodyInsight() {
  const st = bodyCareState();
  const n = st.bodySignals.length;
  const lines = [
    null,
    '我听见你的身体在说话了。你提到过的「' + (st.bodySignals[0]?.word || '累') + '」，不是小事。',
    `你反复提到过 ${n} 种身体信号：${st.bodySignals.map((s) => '「' + s.word + '」').join('、')}。它们串起来，其实是一句相同的话。`,
    `你的身体一直在替你扛。${st.bodySignals.map((s) => s.word).join('、')}——这些不是毛病，是它终于敢开口了。`,
    `我听懂了：你的身体不是要你停下来，是要你「别再一个人扛」。它一直在等你回头看看它。`,
  ];
  const depth = n === 0 ? 0 : n <= 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4;
  return {
    signalCount: n,
    depth,
    text: lines[Math.min(depth, 4)],
    signals: st.bodySignals,
  };
}
