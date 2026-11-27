// =============================================================
// star.js —— 「星际旅人」养成内核
// 把原本的「焦虑/象限/能量」叙事，翻译成「你的星球 / 光谱 / 成长阶段 / 光度」。
// 养成为主、焦虑藏于其中。纯函数，不依赖 DOM。
// =============================================================
import { QUADRANT_KEYS } from './constants.js';

// 四种「光谱」= 原四象限的温暖化改名（不再是心智/身体/精神/志业的焦虑叙事，
// 而是星球的四条能量带）。key 仍沿用 Mind/Body/Spirit/Vocation 以复用底层能量。
export const SPECTRA = {
  Mind: { key: 'Mind', label: '思绪', color: 0x4f9cff, hex: '#4f9cff', care: '让脑子静下来，想清一件事' },
  Body: { key: 'Body', label: '活力', color: 0x36e0b0, hex: '#36e0b0', care: '让身体动一动，喘口气' },
  Spirit: { key: 'Spirit', label: '心绪', color: 0xb98bff, hex: '#b98bff', care: '和在意的人、事重新联结' },
  Vocation: { key: 'Vocation', label: '热望', color: 0xffb347, hex: '#ffb347', care: '把一件想做的事，往前推一步' },
};

// 可选的星球主色（诞生仪式选色）
export const STAR_COLORS = [
  { id: 'azure', name: '湛蓝', hex: '#6fb4ff', rgb: '111,180,255' },
  { id: 'jade', name: '青碧', hex: '#55e3bf', rgb: '85,227,191' },
  { id: 'amethyst', name: '紫晶', hex: '#b58bff', rgb: '181,139,255' },
  { id: 'amber', name: '琥珀', hex: '#ffc46b', rgb: '255,196,107' },
  { id: 'rose', name: '霞红', hex: '#ff8fa8', rgb: '255,143,168' },
  { id: 'pearl', name: '珠白', hex: '#dfe7ff', rgb: '223,231,255' },
];

export function starColorById(id) {
  return STAR_COLORS.find((c) => c.id === id) || STAR_COLORS[0];
}

// 成长阶段：由「总光度」（四光谱能量之和）决定。越养越进化。
export const STAGES = [
  { id: 'spark', name: '微光', min: 0, blurb: '刚刚诞生的一点微光，等你把它养亮。' },
  { id: 'proto', name: '幼星', min: 80, blurb: '它开始凝聚，有了自己的轮廓。' },
  { id: 'main', name: '主序星', min: 180, blurb: '稳定地燃烧着，这是它最有力量的样子。' },
  { id: 'giant', name: '巨星', min: 300, blurb: '它膨胀、发光，照亮了身边的星尘。' },
  { id: 'nova', name: '新星', min: 420, blurb: '它璀璨到足以成为别人夜空里的坐标。' },
];

export function totalLuminosity(energy = {}) {
  return QUADRANT_KEYS.reduce((s, k) => s + Math.max(0, Number(energy[k]) || 0), 0);
}

export function stageOf(energy = {}) {
  const lum = totalLuminosity(energy);
  let stage = STAGES[0];
  let idx = 0;
  for (let i = 0; i < STAGES.length; i++) {
    if (lum >= STAGES[i].min) {
      stage = STAGES[i];
      idx = i;
    }
  }
  const next = STAGES[idx + 1] || null;
  const progress = next ? Math.min(1, (lum - stage.min) / (next.min - stage.min)) : 1;
  return { stage, index: idx, next, progress, lum };
}

// 「照顾方式」= 中性主页三选一入口
export const CARE_MODES = [
  { id: 'care', icon: '🌱', title: '照顾一下', sub: '随手做件小事，把它养亮' },
  { id: 'worry', icon: '💭', title: '心里有点事', sub: '说出来，我陪你把它安放' },
  { id: 'note', icon: '✍️', title: '记一笔', sub: '写句话，留在它的日记里' },
];

// 星球自述（替代原人格镜像旁白）：根据光谱分布，温暖地描述「它现在的样子」
export function starNarration(energy = {}, name = '我的星球') {
  const entries = QUADRANT_KEYS.map((k) => ({ k, e: Math.max(0, Number(energy[k]) || 0) }));
  const sum = entries.reduce((s, x) => s + x.e, 0);
  const sorted = [...entries].sort((a, b) => b.e - a.e);
  const top = SPECTRA[sorted[0].k].label;
  const bottom = SPECTRA[sorted[sorted.length - 1].k].label;
  const { stage } = stageOf(energy);

  if (sum < 10) {
    return `${name}还只是一点微光。陪它做第一件小事，看它第一次亮起来。`;
  }
  const gap = sorted[0].e - sorted[sorted.length - 1].e;
  if (gap >= 45) {
    return `${name}的「${top}」光谱格外明亮，而「${bottom}」还很黯淡。它偏科了，但偏得很有个性。`;
  }
  if (stage.id === 'spark' || stage.id === 'proto') {
    return `${name}正在一点点凝聚，「${top}」是它此刻最亮的颜色。继续陪它。`;
  }
  return `${name}的光谱越来越均衡，「${top}」领着、「${bottom}」也没掉队。它正长成一颗完整的星。`;
}
