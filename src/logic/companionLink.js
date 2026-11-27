// =============================================================
// companionLink.js —— 双人星系（深版 v2）
// 把你和一个在乎的人的星空用「引力」连起来：看不到对方说了什么（隐私），
// 只能看到对方星空的明暗起伏；对方连续变暗时，提示你去关心 TA。
//
// 深化：
//   1) 星桥成长：bridge 0~1，分「初连→熟悉→亲密→共鸣」四档
//   2) TA 的星空有生命：明暗曲线随时间自动演化
//   3) 关心有选择 + 真输入：说句话/分享可写真实内容，TA 会「回话」（对话流）
//   4) 双向感知：你暗时 TA 会反过来关心你
//   5) TA 的状态/梦：TA 的星空不仅有明暗，还有「在忙什么/梦到什么」
//   6) 共同记忆 / 里程碑
// 无后端时用本地模拟「被连接者」；接后端后换成真实数据。
// =============================================================
import { loadGalaxy } from './galaxyStore.js';
import { makeStore } from './storage.js';

const KEY = 'cgc.link.v1';

const DEFAULT = () => ({
  linked: false,
  peerName: '',
  peerBrightness: [],   // 对方最近 7 天明度 0~1
  bridge: 0,            // 星桥成长度 0~1
  createdAt: 0,
  lastEvolveAt: 0,      // 上次「星空演化」时间
  cares: [],            // 关心记录 [{ at, kind, text, reply }]
  milestones: [],
  careCount: 0,
  dialogs: [],          // 对话流 [{ role:'me'|'peer', text, at }]
  peerState: { mood: '平静', busy: '最近在忙自己的事', dream: '' }, // TA 的状态/梦
  peerCaredForYou: [],  // TA 反过来关心你的记录
});

const { read, write } = makeStore(KEY, DEFAULT);

export function loadLink() { return read(); }

// —— 星桥等级 ——
export const BRIDGE_TIERS = [
  { level: 1, min: 0,   name: '初连', hex: '#8fa3c0', desc: '两条星轨刚刚相遇' },
  { level: 2, min: 0.3, name: '熟悉', hex: '#b58bff', desc: '开始能读懂彼此的明暗' },
  { level: 3, min: 0.6, name: '亲密', hex: '#c9b0ff', desc: '你的光，TA 已经习惯' },
  { level: 4, min: 0.85,name: '共鸣', hex: '#ffd27f', desc: '你们的星空，会为彼此而亮' },
];
export function bridgeTier(bridge) {
  let t = BRIDGE_TIERS[0];
  for (const x of BRIDGE_TIERS) if (bridge >= x.min) t = x;
  return t;
}

// —— TA 的状态库（有生命力的「在忙什么/梦到什么」）——
const PEER_STATES = [
  { mood: '平静', busy: '最近在忙一件想做成的事，偶尔熬夜' },
  { mood: '疲惫', busy: '好像有点累，总说没事' },
  { mood: '开心', busy: '最近遇到了点开心的事，总想找人分享' },
  { mood: '沉默', busy: '话变少了，不知道是不是心里有事' },
];
const PEER_DREAMS = [
  'TA 的星空昨晚做了一个梦，梦里有条很久没走的路。',
  'TA 梦见自己站在海边，看着什么，很久没动。',
  'TA 的梦里有一个人，像你，又不太像。',
  'TA 梦见自己飞起来了，又轻轻落回地面。',
];

// 生成一段「有生命」的明暗曲线
function aliveCurve(seed = Date.now()) {
  const days = 7;
  const curve = [];
  let v = 0.55;
  for (let i = 0; i < days; i++) {
    const r = ((seed >> (i * 3)) % 100) / 100;
    const swing = (r - 0.5) * 0.5;
    v = Math.max(0.18, Math.min(0.95, v + swing));
    curve.push(Number(v.toFixed(2)));
  }
  return curve;
}

// 建立连接
export function linkPeer(peerName) {
  const o = read();
  o.linked = true;
  o.peerName = (peerName || '朋友').trim();
  o.peerBrightness = aliveCurve();
  o.bridge = 0.15;
  o.createdAt = Date.now();
  o.lastEvolveAt = Date.now();
  o.cares = [];
  o.milestones = [];
  o.careCount = 0;
  o.dialogs = [];
  o.peerState = PEER_STATES[Math.floor(Math.random() * PEER_STATES.length)];
  o.peerCaredForYou = [];
  return write(o);
}

export function unlink() { return write(DEFAULT()); }

// 让 TA 的星空随时间演化
export function evolveIfNeeded() {
  const o = read();
  if (!o.linked) return o;
  const now = Date.now();
  const DAY = 86400000;
  const elapsedDays = Math.floor((now - (o.lastEvolveAt || now)) / DAY);
  if (elapsedDays > 0) {
    let curve = o.peerBrightness.slice(1);
    const last = curve[curve.length - 1] ?? 0.5;
    const r = ((now >> 5) % 100) / 100;
    const next = Math.max(0.18, Math.min(0.95, last + (r - 0.5) * 0.5));
    curve.push(Number(next.toFixed(2)));
    o.peerBrightness = curve;
    // 状态也可能随演化变化
    if (elapsedDays >= 2) {
      o.peerState = PEER_STATES[Math.floor(Math.random() * PEER_STATES.length)];
      if (!o.peerState.dream) o.peerState.dream = '';
    }
    o.lastEvolveAt = now;
    write(o);
  }
  return o;
}

// —— 关心方式 ——
export const CARE_KINDS = [
  { id: 'say', label: '说句话', icon: '💬', desc: '说一句你想对 TA 说的话' },
  { id: 'share', label: '分享一件事', icon: '☀️', desc: '把今天的一件事分给 TA' },
  { id: 'stay', label: '只是陪着', icon: '🫂', desc: '什么都不说，就待着' },
];

// TA 的「回话」（对话流）——会根据你的关心方式/内容，回应一句（模拟 TA）
function peerReplyFor(kind, text, peerName, tierName) {
  const t = (text || '').trim();
  if (kind === 'say') {
    if (t) return `「${t.slice(0, 20)}」—— TA 看到了，回了一句：「好。」然后星轨亮了一点。`;
    return `TA 好像知道你在，什么都没说，但心里暖了一下。`;
  }
  if (kind === 'share') {
    if (t) return `你分享了「${t.slice(0, 20)}」，TA 回：「真好，下次也带我去。」`;
    return `你把今天的一点光分给了 TA，TA 回了个笑脸。`;
  }
  return `你就这样安静地陪着。TA 没说话，但你们的星桥，又稳了一点。`;
}

// 关心一次（真实输入内容 + 对话流 + TA 回话）
export function sendCare(kind = 'say', text = '') {
  const o = evolveIfNeeded();
  if (!o.linked) return o;
  const boost = { say: 0.1, share: 0.14, stay: 0.16 }[kind] || 0.1;
  o.bridge = Math.min(1, o.bridge + boost);
  o.careCount += 1;

  const heal = { say: 0.08, share: 0.12, stay: 0.15 }[kind] || 0.08;
  o.peerBrightness = o.peerBrightness.map((b, i) => (i >= o.peerBrightness.length - 2 ? Math.min(1, b + heal) : b));

  const tierName = bridgeTier(o.bridge).name;
  const reply = peerReplyFor(kind, text, o.peerName, tierName);

  o.cares.unshift({ at: Date.now(), kind, text, reply });
  if (o.cares.length > 60) o.cares.length = 60;

  // 对话流：记录你说的 + TA 回的
  if (text && kind !== 'stay') {
    o.dialogs.push({ role: 'me', text, at: Date.now() });
  }
  o.dialogs.push({ role: 'peer', text: reply.replace(/^「.*?」—— /, '').replace(/^你分享了.*?TA 回：/, ''), at: Date.now() });
  if (o.dialogs.length > 60) o.dialogs.length = 60;

  write(o);
  return { ...o, reply };
}

// 双向感知：你暗时（最近情绪低），TA 会反过来关心你
export function peerCareForYou() {
  const o = evolveIfNeeded();
  if (!o.linked) return null;
  const g = loadGalaxy();
  const moods = g.moods || [];
  const recent = moods.slice(0, 6);
  const low = recent.filter((m) => ['sad', 'tired', 'anxious', 'angry', 'lost'].includes(m.emotion)).length;
  const tierName = bridgeTier(o.bridge).name;
  if (low >= 3 && o.bridge >= 0.3) {
    const msgs = [
      `${o.peerName} 好像察觉到你的星空有点暗了。TA 在星桥那头，轻轻亮了一下，像在说「我在」。`,
      `你的低落，隔着星桥传过去了。${o.peerName} 回了一小团暖光——这是「${tierName}」才有的感应。`,
    ];
    return { text: msgs[Math.floor(Math.random() * msgs.length)] };
  }
  return null;
}

// 是否该提示关心（对方连续低于阈值）
export function careHint() {
  const o = evolveIfNeeded();
  if (!o.linked || o.peerBrightness.length < 3) return null;
  const last3 = o.peerBrightness.slice(-3);
  const avg = last3.reduce((a, b) => a + b, 0) / last3.length;
  if (avg < 0.4) {
    return { peerName: o.peerName, text: `${o.peerName} 的星空，最近暗了几天了。也许，可以给 TA 发条消息。` };
  }
  return null;
}

// 「感受 TA」：汐解读对方的情绪波动
export function feelPeer() {
  const o = evolveIfNeeded();
  if (!o.linked || o.peerBrightness.length < 3) return null;
  const curve = o.peerBrightness;
  const last = curve[curve.length - 1];
  const prevAvg = (curve.slice(0, -1).reduce((a, b) => a + b, 0) / Math.max(1, curve.length - 1));

  let state, interpretation, advice;
  if (last < 0.35) {
    state = '低暗';
    interpretation = `${o.peerName} 的星空最近很暗。TA 可能正扛着什么，只是没说出来。`;
    advice = `别问"你怎么了"，就发一句"我在"，或者约 TA 出来走走。被记得，就是最好的光。`;
  } else if (last < prevAvg - 0.15) {
    state = '转暗';
    interpretation = `${o.peerName} 的星空在一点点变暗。这种缓慢的暗，往往是心里攒了事。`;
    advice = `可以自然地多聊两句，让 TA 知道你在。不用点破，陪伴本身就在发光。`;
  } else if (last > prevAvg + 0.15) {
    state = '转亮';
    interpretation = `${o.peerName} 的星空最近亮起来了。TA 大概缓过来了，或者遇到了好事。`;
    advice = `别吝啬你的开心，和 TA 一起高兴一下。好的时候被看见，也很重要。`;
  } else {
    state = '平稳';
    interpretation = `${o.peerName} 的星空很平稳。TA 最近应该过得还可以。`;
    advice = `不用刻意，偶尔一句"今天怎么样"就很好。陪伴是细水长流。`;
  }
  return { peerName: o.peerName, state, interpretation, advice };
}

// 里程碑检测（惰性：在 linkState 里调用，达标即写入）
function ensureMilestones(o) {
  const now = Date.now();
  const days = Math.floor((now - o.createdAt) / 86400000);
  const add = (text) => {
    if (!o.milestones.some((m) => m.text === text)) o.milestones.unshift({ at: now, text });
  };
  if (days >= 1) add(`你和 ${o.peerName} 的星桥，已经亮了一整天了。`);
  if (days >= 3) add(`陪 TA 走过 ${days} 天了。有些陪伴，不在语言里。`);
  if (days >= 7) add(`整整 ${days} 天。你们的星空，早就不是各亮各的了。`);
  if (o.careCount >= 5) add(`你已经给 TA 送过 ${o.careCount} 次光了。`);
  if (o.bridge >= 0.85) add(`星桥抵达「共鸣」—— TA 暗时你会知道，你暗时 TA 也会。`);
  return o;
}

// 双人星系的完整状态
export function linkState() {
  const o = evolveIfNeeded();
  if (!o.linked) return { linked: false };
  ensureMilestones(o);
  write(o);
  const tier = bridgeTier(o.bridge);
  const next = BRIDGE_TIERS.find((x) => x.level === tier.level + 1) || null;
  const days = Math.floor((Date.now() - o.createdAt) / 86400000);
  const feel = feelPeer();
  const peerState = o.peerState || PEER_STATES[0];
  return {
    linked: true,
    peerName: o.peerName,
    peerBrightness: o.peerBrightness,
    bridge: o.bridge,
    tier,
    nextTier: next,
    days,
    cares: o.cares,
    careCount: o.careCount,
    milestones: o.milestones,
    feel,
    hint: careHint(),
    dialogs: o.dialogs,
    peerState,
    peerCare: peerCareForYou(),
  };
}
