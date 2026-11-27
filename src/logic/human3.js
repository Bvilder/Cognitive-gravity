// =============================================================
// human3.js —— Human 3.0 人格镜像内核
// 把「四个象限的能量」解释成一个会波动、会说话的人格状态。
//   · 能量是唯一真相源，等级由能量派生（能量衰减 => 可降级）
//   · 自然衰减：不维护则固化回落
//   · 平衡关系：超载象限的解药在「行动象限」（显性化给用户）
//   · 人格旁白：根据当前四象限分布，生成一句镜像自述
// 纯函数，不依赖 DOM。
// =============================================================
import {
  QUADRANT_KEYS,
  QUADRANTS,
  LEVELS,
  LEVEL_THRESHOLDS,
  ENERGY_MAX,
  DECAY_PER_DAY,
  DECAY_FLOOR,
  BALANCE_MAP,
  BALANCE_LINES,
} from './constants.js';

// 能量 -> 等级（1~3）
export function energyToLevel(energy) {
  const e = Math.max(0, Number(energy) || 0);
  let lv = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (e >= LEVEL_THRESHOLDS[i]) lv = i + 1;
  }
  return lv;
}

// 由能量映射整套等级
export function deriveLevels(energyMap = {}) {
  const out = {};
  for (const k of QUADRANT_KEYS) out[k] = energyToLevel(energyMap[k]);
  return out;
}

// 等级名，如 Body L2 => "苏醒"
export function levelName(quadrant, level) {
  return (LEVELS[quadrant] || [])[(level || 1) - 1] || '';
}

/**
 * 对能量应用「自然衰减」。按距离上次衰减的真实天数回落，带地板值。
 * @returns {energy, decayed, lastDecayAt} decayed=本次衰减的总量
 */
export function applyDecay(energyMap = {}, lastDecayAt, now = Date.now()) {
  const last = Number(lastDecayAt) || now;
  const days = Math.max(0, (now - last) / 86400000);
  if (days < 0.01) {
    return { energy: { ...energyMap }, decayed: 0, lastDecayAt: last };
  }
  const drop = DECAY_PER_DAY * days;
  const energy = {};
  let total = 0;
  for (const k of QUADRANT_KEYS) {
    const before = Math.max(0, Number(energyMap[k]) || 0);
    const after = before <= DECAY_FLOOR ? before : Math.max(DECAY_FLOOR, before - drop);
    energy[k] = Math.round(after);
    total += before - energy[k];
  }
  return { energy, decayed: Math.round(total), lastDecayAt: now };
}

// 行动象限（解药）—— 把「超载象限」映射到该去充能的象限
export function balanceTarget(overloadQuadrant) {
  return BALANCE_MAP[overloadQuadrant] || 'Vocation';
}

// 显性化的平衡解释（刘看山说破）
export function balanceLine(overloadQuadrant) {
  return BALANCE_LINES[overloadQuadrant] || BALANCE_LINES.Vocation;
}

/**
 * 人格镜像旁白：根据当前四象限能量分布，生成一句镜像自述。
 * 规则：找出最强象限(主导)与最弱象限(亏空)，结合整体水位给出一句话。
 * 本地模板实现；接 API 后可替换为更智能的生成。
 */
export function personaNarration(energyMap = {}) {
  const entries = QUADRANT_KEYS.map((k) => ({ k, e: Math.max(0, Number(energyMap[k]) || 0) }));
  const sum = entries.reduce((s, x) => s + x.e, 0);
  const sorted = [...entries].sort((a, b) => b.e - a.e);
  const top = sorted[0];
  const bottom = sorted[sorted.length - 1];
  const topLabel = QUADRANTS[top.k].label;
  const botLabel = QUADRANTS[bottom.k].label;

  // 冷启动
  if (sum < 10) {
    return {
      title: '镜像尚未成形',
      line: '你还没有在任何象限留下痕迹。丢一件焦虑进来，让我开始认识你。',
      mood: 'dormant',
    };
  }

  const gap = top.e - bottom.e;
  const avg = sum / 4;

  // 严重偏科：某象限远超其它
  if (gap >= 45) {
    return {
      title: `偏科的 Human 3.0`,
      line: `你把几乎所有能量都喂给了「${topLabel}」，而「${botLabel}」正在固化。镜子里的你，是一个用力过猛的侧影。`,
      mood: 'imbalanced',
      strong: top.k,
      weak: bottom.k,
    };
  }

  // 整体亏空
  if (avg < 30) {
    return {
      title: '低水位运行',
      line: `四个象限都在低位徘徊，「${botLabel}」尤其亏空。别急着突破，先让任意一个象限活过来。`,
      mood: 'low',
      weak: bottom.k,
    };
  }

  // 高位均衡
  if (avg >= 60 && gap < 30) {
    return {
      title: '趋于完整的镜像',
      line: `四象限彼此支撑，「${topLabel}」领跑而「${botLabel}」没有掉队。这是 Human 3.0 该有的样子——均衡地强。`,
      mood: 'whole',
      strong: top.k,
    };
  }

  // 一般均衡/成长中
  return {
    title: '生长中的镜像',
    line: `「${topLabel}」是你当前的锚点，「${botLabel}」还在等你回头看它一眼。保持，然后补齐短板。`,
    mood: 'growing',
    strong: top.k,
    weak: bottom.k,
  };
}

// 工具：钳制能量上限
export function clampEnergy(v) {
  return Math.max(0, Math.min(ENERGY_MAX, Math.round(Number(v) || 0)));
}
