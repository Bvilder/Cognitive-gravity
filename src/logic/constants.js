// 四象限定义：心智 / 身体 / 精神 / 志业
export const QUADRANTS = {
  Mind: { key: 'Mind', label: '心智', color: 0x4f9cff, hex: '#4f9cff' },
  Body: { key: 'Body', label: '身体', color: 0x36e0b0, hex: '#36e0b0' },
  Spirit: { key: 'Spirit', label: '精神', color: 0xb98bff, hex: '#b98bff' },
  Vocation: { key: 'Vocation', label: '志业', color: 0xffb347, hex: '#ffb347' },
};

export const QUADRANT_KEYS = ['Mind', 'Body', 'Spirit', 'Vocation'];

// 状态机阶段（新增 ABYSS 深渊溯源 + MILESTONE 里程碑）
export const PHASE = {
  IDLE_INPUT: 'IDLE_INPUT',
  ABYSS_TRACE: 'ABYSS_TRACE',          // 新增：深渊溯源前置环节
  COLLAPSING: 'COLLAPSING',
  DRAGGING_INTERVENTION: 'DRAGGING_INTERVENTION',
  METEOR_ROUTING: 'METEOR_ROUTING',
  MILESTONE: 'MILESTONE',               // 新增：里程碑结算
};

// Human 3.0 等级模型：每个象限 L1~L3，低等级=负面固化态，升级后=进阶态
export const LEVELS = {
  Mind: ['固化', '流动', '洞察'],       // 心智 L1 固化 -> L2 流动 -> L3 洞察
  Body: ['沉滞', '苏醒', '充盈'],       // 身体
  Spirit: ['内耗', '松弛', '丰盈'],     // 精神
  Vocation: ['停滞', '破局', '笃行'],   // 志业
};

// 等级阈值（能量 -> 等级）：能量是唯一真相源，等级由能量派生，因此能量衰减会导致降级。
// energy < 40 => L1；40~79 => L2；>=80 => L3
export const LEVEL_THRESHOLDS = [0, 40, 80];
export const ENERGY_MAX = 120;

// 每日自然衰减：不维护则固化回落。单位=能量/天，带地板值避免直接归零。
export const DECAY_PER_DAY = 6;
export const DECAY_FLOOR = 5;

// 每个象限单次行动获得的能量
export const ENERGY_GAIN = { Mind: 20, Body: 15, Spirit: 18, Vocation: 10 };

// ★ 焦虑平衡关系：某象限「超载」时，真正的解药是去「行动象限」充能。
// 这是对抗焦虑的核心洞察——不要在烧着的象限里死磕，去相邻的空载象限做一件小事。
export const BALANCE_MAP = {
  Mind: 'Vocation',   // 心智空转/信息焦虑 -> 去志业做一件能被看见的事
  Vocation: 'Body',   // 职业焦虑 -> 先把身体电量充上
  Body: 'Spirit',     // 身体沉滞 -> 去精神象限找联结与意义
  Spirit: 'Mind',     // 精神内耗 -> 去心智象限用一次具体思考锚定
};

// 平衡逻辑的「说破」文案：在放飞/诊断时让刘看山解释为什么解药在别处
export const BALANCE_LINES = {
  Mind: '你的心智在空转——越想越焦虑。解药不在脑子里，在「志业」：去做一件能被别人看见的小事。',
  Vocation: '你在为志业透支，但真正拖垮你的是耗尽的电量。先去「身体」象限充能，再谈破局。',
  Body: '身体的沉滞，往往是精神先断了联结。去「精神」象限，找回一点意义感和关系。',
  Spirit: '精神的内耗，靠「想」只会更深。去「心智」象限，用一次具体的思考把自己锚定住。',
};

// 勋章阶梯：按累计完成行动次数解锁（放飞流程里即时触发）
export const BADGES = [
  { threshold: 1, id: 'breaker_1', name: '破局者·初阶', desc: '第一次把星球拉出黑洞' },
  { threshold: 3, id: 'breaker_2', name: '破局者·进阶', desc: '连续三次完成微行动' },
  { threshold: 5, id: 'navigator', name: '星图领航员', desc: '累计五次照亮象限' },
  { threshold: 8, id: 'human3', name: 'Human 3.0 觉醒者', desc: '八次跃迁，认知重构' },
];

// ★ P5 成就系统：基于「行为模式」而非单纯次数，在个人主页结算展示。
// 每条 check(stats) 返回布尔；stats 聚合自 progress + events。
export const ACHIEVEMENTS = [
  { id: 'first_break', icon: '🌟', name: '第一次破局', desc: '完成你的第一个微行动', check: (s) => s.totalActions >= 1 },
  { id: 'harvest_1', icon: '🖋️', name: '落笔有声', desc: '第一次写下行动后的收获', check: (s) => s.harvested >= 1 },
  { id: 'four_touch', icon: '🧭', name: '四象触达', desc: '四个象限都至少照亮过一次', check: (s) => ['Mind', 'Body', 'Spirit', 'Vocation'].every((k) => (s.byQuadrant[k] || 0) >= 1) },
  { id: 'all_l2', icon: '⚖️', name: '均衡觉醒', desc: '四个象限全部达到 L2 以上', check: (s) => ['Mind', 'Body', 'Spirit', 'Vocation'].every((k) => (s.levels[k] || 1) >= 2) },
  { id: 'deep_focus', icon: '🎯', name: '专注深潜', desc: '同一象限累计照亮 3 次', check: (s) => Object.values(s.byQuadrant || {}).some((v) => v >= 3) },
  { id: 'reflector', icon: '📖', name: '反思者', desc: '累计写下 3 条收获', check: (s) => s.harvested >= 3 },
  { id: 'ascendant', icon: '🚀', name: '跃迁者', desc: '累计完成 8 次微行动', check: (s) => s.totalActions >= 8 },
  { id: 'human3_whole', icon: '💠', name: 'Human 3.0 · 完整', desc: '四象限全部达到 L3', check: (s) => ['Mind', 'Body', 'Spirit', 'Vocation'].every((k) => (s.levels[k] || 1) >= 3) },
];

// 向导台词（去 IP 化：不再反复自报家门，弱化角色、只在关键步骤出现）
export const FOX_LINES = {
  [PHASE.IDLE_INPUT]: '',
  [PHASE.ABYSS_TRACE]: '这事儿困住的不止你一个——看看，有多少人问过一模一样的问题。',
  [PHASE.COLLAPSING]: '你的劲儿，全堵在一个地方出不来了。',
  [PHASE.DRAGGING_INTERVENTION]: '堵着的地方死磕没用。把这股气，甩到真正该发力的地方去。',
  [PHASE.METEOR_ROUTING]: '稳了。把这一下的真实感受留下来，它会变成一颗飞出去的流星。',
  [PHASE.MILESTONE]: '一件小事做掉了，它就更亮了一点。',
};
