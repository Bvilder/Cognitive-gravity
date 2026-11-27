// =============================================================
// galaxy.js —— 「活星系」核心模型（所有 8 个创新的共同地基）
// 星系 = AI 眼里的你：四大星域(光谱) + 由对话诞生的恒星 + 情绪时序 + 星座 + 梦。
// 对话↔星系双向绑定：每句话经分析 -> 点亮星域、也可能诞生恒星。
// 纯数据/纯函数，不依赖 DOM。持久化在 galaxyStore.js。
// =============================================================

// 四大星域（沿用底层四维，温暖化命名）
export const DOMAINS = {
  Mind:     { key: 'Mind',     label: '思绪', hex: '#6fb4ff', rgb: '111,180,255' },
  Body:     { key: 'Body',     label: '活力', hex: '#55e3bf', rgb: '85,227,191' },
  Spirit:   { key: 'Spirit',   label: '心绪', hex: '#b58bff', rgb: '181,139,255' },
  Vocation: { key: 'Vocation', label: '热望', hex: '#ffc46b', rgb: '255,196,107' },
};
export const DOMAIN_KEYS = ['Mind', 'Body', 'Spirit', 'Vocation'];

// 情绪 -> 星域映射（粗粒度；真 AI 接入后由模型判定更准）
export const EMOTION_DOMAIN = {
  anxious: 'Mind',
  tired: 'Body',
  sad: 'Spirit',
  angry: 'Spirit',
  lost: 'Mind',
  happy: 'Vocation',
  neutral: 'Mind',
};

// 情绪调色（用于星域扰动的颜色倾向）
export const EMOTION_TONE = {
  anxious: '#ff6b73',
  tired: '#9ad0c0',
  sad: '#8fb3ff',
  angry: '#ff8f6b',
  lost: '#b0a0ff',
  happy: '#ffd27f',
  neutral: '#cdd6ff',
};

// ---- 恒星命名：从一句话里抽取「像成就/事件」的短语（创新6：对话即创世）----
const ACHIEVE_HINTS = ['写完', '做完', '搞定', '完成', '终于', '通过', '面试', '提交', '发出', '坚持', '跑了', '去了', '开始', '戒了', '谈成', '签了', '毕业', '辞职', '入职'];
export function extractStarName(text) {
  const t = String(text || '').replace(/[，。！？、；：\s]/g, '');
  for (const h of ACHIEVE_HINTS) {
    const idx = t.indexOf(h);
    if (idx !== -1) {
      // 取命中动词 + 其后宾语的一小段，更像"一件事"
      const after = t.slice(idx, idx + 8);
      // 若动词前紧邻名词（如"论文写完"），把前面 1~4 字也带上
      const beforeStart = Math.max(0, idx - 4);
      const before = t.slice(beforeStart, idx);
      const name = (before.match(/[\u4e00-\u9fa5A-Za-z]+$/)?.[0] || '') + after;
      return name.slice(0, 10) || h;
    }
  }
  return null;
}

// ---- 星座命名矩阵（创新5）：由稳定模式映射出专属星座名 + 释义 ----
export const CONSTELLATION_RULES = [
  {
    id: 'night_builder',
    name: '深夜筑梦者座',
    test: (s) => s.patterns.includes('tired_then_vocation'),
    blurb: '你总在最累的时候，产出最多的想法。',
  },
  {
    id: 'mind_storm',
    name: '思绪风暴座',
    test: (s) => s.dominant === 'Mind' && s.domCount >= 4,
    blurb: '你的脑子很少停下，世界在你那里总是高速运转。',
  },
  {
    id: 'quiet_tide',
    name: '静默潮汐座',
    test: (s) => s.dominant === 'Spirit' && s.domCount >= 4,
    blurb: '你的情绪像潮水，深、静，也有自己的节律。',
  },
  {
    id: 'burning_comet',
    name: '燃烧彗星座',
    test: (s) => s.dominant === 'Vocation' && s.domCount >= 4,
    blurb: '你一旦认定方向，就燃烧着往前冲。',
  },
  {
    id: 'reviving_spring',
    name: '复苏之泉座',
    test: (s) => s.recovered,
    blurb: '你一次次从低谷里，把自己重新点亮。',
  },
];

// 从星系统计里解出当前可命名的星座（返回第一个命中的）
export function resolveConstellation(stats) {
  for (const r of CONSTELLATION_RULES) {
    try {
      if (r.test(stats)) return { id: r.id, name: r.name, blurb: r.blurb };
    } catch {}
  }
  return null;
}

// ---- 星系天气预报（创新7）：基于情绪时序预测低谷 ----
// 简化：统计最近情绪里 sad/lost/tired 的密度，高则预警
export function forecastMood(moods = []) {
  if (moods.length < 4) return null;
  const recent = moods.slice(0, 8);
  const low = recent.filter((m) => ['sad', 'lost', 'tired', 'anxious'].includes(m.emotion)).length;
  const ratio = low / recent.length;
  if (ratio >= 0.6) {
    return { level: 'storm', text: '你的星空最近乌云密布——这几天也许会有一场情绪流星雨。我会守着你。' };
  }
  if (ratio >= 0.35) {
    return { level: 'cloudy', text: '你的星空有点阴——注意给自己留一点喘息。' };
  }
  return { level: 'clear', text: '你的星空最近挺清朗的，保持住。' };
}

// ---- 星系做梦（创新1）：用对话碎片重组一段超现实意象 ----
const DREAM_TEMPLATES = [
  (a, b) => `昨晚你的星空做了一个梦——「${a}」那片星域长出一座桥，通向很久没亮的「${b}」。`,
  (a, b) => `梦里，你说过的话化作流星，在「${a}」和「${b}」之间来回穿行，像在缝合什么。`,
  (a, b) => `你的星空梦见：「${a}」的光，悄悄分了一半，去照亮正在变暗的「${b}」。`,
  (a) => `昨晚「${a}」那片星域格外亮，像是有什么话，一直没说出口。`,
];
export function composeDream(recentDomains = []) {
  const uniq = [...new Set(recentDomains)];
  const a = DOMAINS[uniq[0]]?.label || '思绪';
  const b = DOMAINS[uniq[1]]?.label || '心绪';
  const tpl = DREAM_TEMPLATES[Math.floor(Math.random() * DREAM_TEMPLATES.length)];
  return tpl(a, b);
}
