// =============================================================
// progressStore.js —— 里程碑与星图系统的本地持久化层（localStorage）
// 存储：各象限能量 / 已解锁勋章 / 行动记录 / 上次衰减时间
// 等级不再独立存储，而是由能量派生（见 human3.js），因此能量衰减可导致降级。
// 纯函数式读写，SSR / 无 storage 环境下安全降级到内存。
// =============================================================
import { QUADRANT_KEYS, ENERGY_GAIN, BADGES } from './constants.js';
import { deriveLevels, applyDecay, clampEnergy } from './human3.js';
import { stageOf } from './star.js';

const KEY = 'cgc.progress.v1';

const DEFAULT = () => ({
  energy: { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 }, // 四光谱能量（唯一真相源）
  badges: [],          // 已解锁纪念物 id[]
  actions: [],         // { quadrant, feedback, at }[]
  totalActions: 0,
  lastDecayAt: Date.now(), // 上次衰减时间戳
  onboarded: false,    // 是否完成「星球诞生仪式」
  star: null,          // { name, colorId, bornAt } —— 你的星球身份
  baseline: null,      // 诞生时的初始光谱（全 0），保留以便「初始 vs 当前」
});

let memoryFallback = null;

function safeParse(raw) {
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o !== 'object') return null;
    const base = DEFAULT();
    return {
      energy: { ...base.energy, ...(o.energy || {}) },
      badges: Array.isArray(o.badges) ? o.badges : [],
      actions: Array.isArray(o.actions) ? o.actions : [],
      totalActions: Number(o.totalActions) || 0,
      // 兼容旧存档：无 lastDecayAt 时以「现在」起算，避免一次性巨额衰减
      lastDecayAt: Number(o.lastDecayAt) || Date.now(),
      onboarded: !!o.onboarded,
      baseline: o.baseline || null,
      star: o.star || null,
    };
  } catch {
    return null;
  }
}

// 把 energy 钳制 + 派生 levels，附加到状态上（levels 只读派生字段）
function withDerived(state) {
  const energy = {};
  for (const k of QUADRANT_KEYS) energy[k] = clampEnergy(state.energy[k]);
  return { ...state, energy, levels: deriveLevels(energy) };
}

/**
 * 读取进度。读取时惰性应用自然衰减（关键：让雷达随真实时间波动）。
 * @param {boolean} opts.decay 是否应用衰减并写回（默认 true）
 */
export function loadProgress(opts = {}) {
  const applyDecayOnLoad = opts.decay !== false;
  let state;
  try {
    const raw = window.localStorage.getItem(KEY);
    state = (raw && safeParse(raw)) || DEFAULT();
  } catch {
    state = memoryFallback || DEFAULT();
  }

  if (applyDecayOnLoad) {
    const { energy, decayed, lastDecayAt } = applyDecay(state.energy, state.lastDecayAt);
    state.energy = energy;
    state.lastDecayAt = lastDecayAt;
    if (decayed > 0) saveProgress(state); // 衰减后写回
  }
  return withDerived(state);
}

export function saveProgress(state) {
  // 持久化时不写派生的 levels，避免与 energy 不一致
  const { levels, ...persist } = state;
  memoryFallback = persist;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(persist));
  } catch {
    /* 隐私模式 / 配额满：保留内存态 */
  }
  return state;
}

export function resetProgress() {
  const fresh = DEFAULT();
  saveProgress(fresh);
  return withDerived(fresh);
}

/**
 * 完成一次行动 -> 结算：能量累加（派生出等级变化）+ 勋章解锁。
 * @returns { state, result } result 含本次等级变化/新勋章等用于触发特效
 */
export function completeAction({ quadrant, feedback }) {
  const base = loadProgress(); // 结算前先把衰减算清
  const q = QUADRANT_KEYS.includes(quadrant) ? quadrant : 'Vocation';

  const prevLevel = base.levels[q] || 1;

  // 能量累加（钳制上限）
  const gain = ENERGY_GAIN[q] || 10;
  const nextEnergy = { ...base.energy, [q]: clampEnergy((base.energy[q] || 0) + gain) };

  const state = {
    energy: nextEnergy,
    badges: [...base.badges],
    actions: [{ quadrant: q, feedback: feedback || '', at: Date.now() }, ...base.actions].slice(0, 50),
    totalActions: base.totalActions + 1,
    lastDecayAt: base.lastDecayAt,
    onboarded: base.onboarded,
    baseline: base.baseline,
    star: base.star,
  };

  const derived = withDerived(state);
  const nextLevel = derived.levels[q] || 1;
  const leveledUp = nextLevel > prevLevel;

  // 星球成长阶段变化（养成进化）
  const prevStage = stageOf(base.energy).index;
  const nextStage = stageOf(derived.energy).index;
  const evolved = nextStage > prevStage;

  // 纪念物解锁
  const newBadges = [];
  for (const b of BADGES) {
    if (state.totalActions >= b.threshold && !state.badges.includes(b.id)) {
      state.badges.push(b.id);
      newBadges.push(b);
    }
  }

  saveProgress(derived);

  return {
    state: derived,
    result: { quadrant: q, gain, prevLevel, nextLevel, leveledUp, newBadges, evolved, nextStageIndex: nextStage },
  };
}

// 工具：按 id 取勋章定义
export function badgeById(id) {
  return BADGES.find((b) => b.id === id) || null;
}

// ★ 星球诞生仪式：记录星球身份（名字/颜色），能量从 0 起（养成从微光开始）。
export function completeBirth({ name, colorId }) {
  const base = loadProgress({ decay: false });
  const star = { name: (name || '').trim() || '无名星', colorId: colorId || 'azure', bornAt: Date.now() };
  const state = {
    ...base,
    star,
    onboarded: true,
    baseline: { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 },
    lastDecayAt: Date.now(),
  };
  const derived = withDerived(state);
  saveProgress(derived);
  return derived;
}

// ★ 星球改名：随时给星球换名字（名字是「我的星球」身份的一部分）
export function renameStar(name) {
  const base = loadProgress({ decay: false });
  const star = { ...(base.star || { colorId: 'azure', bornAt: Date.now() }), name: (name || '').trim() || '我的星球' };
  const state = { ...base, star };
  const derived = withDerived(state);
  saveProgress(derived);
  return derived;
}

// 是否已完成诞生仪式
export function isOnboarded() {
  return !!loadProgress({ decay: false }).onboarded;
}

// ★「记一笔」：轻量照顾——给当前最黯淡的光谱补一点光，记一次行动。
// 用于中性入口的 note / 以及 care 的即时正反馈，不走完整放飞流程。
export function logCare({ quadrant, note, gain = 8 }) {
  const base = loadProgress();
  let q = quadrant;
  if (!QUADRANT_KEYS.includes(q)) {
    // 未指定则补最黯淡的光谱
    q = [...QUADRANT_KEYS].sort((a, b) => (base.energy[a] || 0) - (base.energy[b] || 0))[0];
  }
  const prevStage = stageOf(base.energy).index;
  const nextEnergy = { ...base.energy, [q]: clampEnergy((base.energy[q] || 0) + gain) };
  const state = {
    ...base,
    energy: nextEnergy,
    actions: [{ quadrant: q, feedback: note || '', at: Date.now(), kind: 'care' }, ...base.actions].slice(0, 50),
    totalActions: base.totalActions + 1,
  };
  const derived = withDerived(state);
  const evolved = stageOf(derived.energy).index > prevStage;
  saveProgress(derived);
  return { state: derived, result: { quadrant: q, gain, evolved } };
}
