// =============================================================
// spiritStore.js —— 多重星灵的深度状态（localStorage）
// 每个星灵独立的：关系值 bond / 性格倾向 lean / 解锁阶段 tier / 对话次数。
// 承载玩法循环：召唤专属对话 → 积累关系值 → 解锁更深台词和能力；
// 吵架站队 → 改变星灵性格走向 → 影响之后所有回应。
// =============================================================
import { DOMAIN_KEYS } from './galaxy.js';

const KEY = 'cgc.spirits.v1';
let mem = null;

// 关系阶段门槛（bond 0~100）
export const BOND_TIERS = [
  { tier: 0, min: 0, name: '初遇', desc: '它还在试探着认识你' },
  { tier: 1, min: 25, name: '熟络', desc: '它开始对你说点心里话' },
  { tier: 2, min: 55, name: '交心', desc: '它愿意为你，和别的星灵吵架' },
  { tier: 3, min: 85, name: '羁绊', desc: '它懂你，胜过你懂自己' },
];

const DEFAULT = () => {
  const s = {};
  for (const k of DOMAIN_KEYS) {
    // lean: -1(更温柔/克制) ~ +1(更激进/本性)，由站队累积改变
    s[k] = { bond: 0, lean: 0, talks: 0 };
  }
  return { spirits: s, lastSummon: null };
};

function read() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const o = raw ? JSON.parse(raw) : null;
    if (!o) return DEFAULT();
    const base = DEFAULT();
    for (const k of DOMAIN_KEYS) o.spirits[k] = { ...base.spirits[k], ...(o.spirits?.[k] || {}) };
    return { ...base, ...o };
  } catch { return mem || DEFAULT(); }
}
function write(o) { mem = o; try { window.localStorage.setItem(KEY, JSON.stringify(o)); } catch {} return o; }

export function loadSpirits() { return read(); }

export function tierOf(bond) {
  let t = BOND_TIERS[0];
  for (const x of BOND_TIERS) if (bond >= x.min) t = x;
  return t;
}
export function nextTier(bond) {
  return BOND_TIERS.find((x) => x.min > bond) || null;
}

// 与某星灵对话一次 -> 关系值增长
export function talkTo(domain, gain = 6) {
  const g = read();
  const sp = g.spirits[domain];
  if (!sp) return g;
  const prevTier = tierOf(sp.bond).tier;
  sp.bond = Math.min(100, sp.bond + gain);
  sp.talks += 1;
  g.lastSummon = domain;
  write(g);
  const newTier = tierOf(sp.bond).tier;
  return { state: g, leveledUp: newTier > prevTier, tier: tierOf(sp.bond) };
}

// 站队：在一次吵架里支持 winner、冷落 loser -> 改变各自性格倾向 + 关系值
export function takeSide(winnerDomain, loserDomain) {
  const g = read();
  if (g.spirits[winnerDomain]) {
    g.spirits[winnerDomain].bond = Math.min(100, g.spirits[winnerDomain].bond + 8);
    g.spirits[winnerDomain].lean = Math.min(1, g.spirits[winnerDomain].lean + 0.25); // 被支持 -> 更坚持本性
  }
  if (g.spirits[loserDomain]) {
    g.spirits[loserDomain].bond = Math.max(0, g.spirits[loserDomain].bond - 3);
    g.spirits[loserDomain].lean = Math.max(-1, g.spirits[loserDomain].lean - 0.15); // 被冷落 -> 收敛
  }
  write(g);
  return g;
}

export function bondOf(domain) {
  return read().spirits[domain]?.bond || 0;
}
export function leanOf(domain) {
  return read().spirits[domain]?.lean || 0;
}
