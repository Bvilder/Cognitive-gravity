// =============================================================
// galaxyStore.js —— 活星系的持久化与演化（localStorage）
// 承载 8 个创新所需的全部状态与操作。
// =============================================================
import {
  DOMAIN_KEYS,
  EMOTION_DOMAIN,
  extractStarName,
  resolveConstellation,
  forecastMood,
  composeDream,
} from './galaxy.js';

const KEY = 'cgc.galaxy.v1';
let mem = null;

const DEFAULT = () => ({
  domains: { Mind: 10, Body: 10, Spirit: 10, Vocation: 10 }, // 四星域光度
  stars: [],          // 创新6：对话诞生的恒星 [{id,name,domain,at}]
  moods: [],          // 情绪时序 [{emotion,domain,at}]
  constellations: [], // 创新5：已命名星座 [{id,name,blurb,at}]
  dreams: [],         // 创新1：星系之梦 [{text,at,seen}]
  bottles: [],        // 创新3：收到的漂流瓶 [{text,at,seen}]
  sentBottles: 0,     // 放出的漂流瓶数
  patterns: [],       // 创新2：考古发现的模式 id[]
  archaeology: {      // 星图考古（遗址/出土物/主线）
    layers: { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 }, // 四个情绪地层的「未挖掘沉积」
    discoveries: [],  // 已出土物（图鉴）
    dug: 0,           // 累计挖掘次数
  },
  lastActiveAt: 0,
  createdAt: 0,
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

export function loadGalaxy() {
  const g = read();
  if (!g.createdAt) { g.createdAt = Date.now(); write(g); }
  return g;
}
export function clamp(v) { return Math.max(0, Math.min(120, Math.round(v))); }

// ---- 轻量心情记录：只记情绪，不改能量、不诞生恒星（心情日志专用） ----
export function logMood(emotion, domain) {
  const g = loadGalaxy();
  const d = domain || EMOTION_DOMAIN[emotion] || 'Mind';
  g.moods.unshift({ emotion, domain: d, at: Date.now() });
  if (g.moods.length > 120) g.moods.length = 120;
  g.lastActiveAt = Date.now();
  write(g);
  return { emotion, domain: d };
}

// ---- 每日闭环：判断「今天」是否已经记录过（情绪/行动） ----
// 用于主界面引导「每日一次」的主流程：今天还没记录时，提示用户去记录。
export function todayRecorded() {
  const g = loadGalaxy();
  const today = new Date().toDateString();
  const last = (g.moods || [])[0];
  return !!last && new Date(last.at).toDateString() === today;
}

// ---- 核心：一句话雕刻星系（对话↔星系双向绑定）----
// 返回本次产生的「事件」给前端做特效：{ domain, brightened, newStar, newConstellation, evolvedDomain }
export function imprint({ text, emotion, domain: forcedDomain }) {
  const g = loadGalaxy();
  const domain = forcedDomain || EMOTION_DOMAIN[emotion] || 'Mind';

  // 1) 点亮对应星域
  const before = g.domains[domain] || 0;
  g.domains[domain] = clamp(before + 9);

  // 2) 情绪时序
  g.moods.unshift({ emotion, domain, at: Date.now() });
  if (g.moods.length > 120) g.moods.length = 120;

  // 2.5) 情绪沉积：给对应星域的地层累积「未挖掘」厚度（考古素材）
  const arch = g.archaeology || (g.archaeology = { layers: { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 }, discoveries: [], dug: 0 });
  if (arch.layers[domain] != null) arch.layers[domain] += 1;

  // 3) 可能诞生一颗「恒星」（创新6：对话即创世）
  let newStar = null;
  const starName = extractStarName(text);
  if (starName) {
    newStar = {
      id: 'st_' + Date.now().toString(36),
      name: starName,
      domain,
      at: Date.now(),
      origin: String(text || '').slice(0, 120), // 诞生那句原话
      emotion,                                   // 当时的情绪
      chapters: [],                              // 后续「续写」：[{text, at}]
      links: [],                                 // 与其它恒星的连线 id[]
    };
    g.stars.unshift(newStar);
    if (g.stars.length > 200) g.stars.length = 200;
    // 诞生恒星额外提亮
    g.domains[domain] = clamp(g.domains[domain] + 6);
  }

  // 4) 模式考古 -> 可能命名新星座（创新2 + 创新5）
  const stats = buildStats(g);
  let newConstellation = null;
  const c = resolveConstellation(stats);
  if (c && !g.constellations.some((x) => x.id === c.id)) {
    newConstellation = { ...c, at: Date.now() };
    g.constellations.unshift(newConstellation);
  }

  g.lastActiveAt = Date.now();
  write(g);
  return { domain, brightened: g.domains[domain] - before, newStar, newConstellation };
}

// ---- 创新2：星图考古——从情绪时序里挖跨时间因果模式 ----
export function buildStats(g = loadGalaxy()) {
  const moods = g.moods || [];
  // 主导星域
  const count = { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 };
  for (const m of moods) if (count[m.domain] != null) count[m.domain] += 1;
  const dominant = DOMAIN_KEYS.reduce((a, b) => (count[b] > count[a] ? b : a), 'Mind');
  const domCount = count[dominant];

  // 模式：tired 之后不久出现 vocation（熬夜后硬撑）/ sad 之前有 tired（崩溃始于透支）
  const patterns = [];
  const seq = moods.map((m) => m.emotion);
  if (hasSeqNear(seq, 'tired', 'happy') || hasSeqNear(seq, 'tired', 'anxious')) patterns.push('tired_then_vocation');
  if (hasSeqNear(seq, 'tired', 'sad')) patterns.push('tired_before_sad');
  // 复苏：曾有连续低谷，之后转 happy/neutral
  const lowStreak = moods.slice(0, 10).filter((m) => ['sad', 'lost', 'tired'].includes(m.emotion)).length;
  const recovered = lowStreak >= 3 && seq.slice(0, 3).some((e) => ['happy', 'neutral'].includes(e));

  return { dominant, domCount, patterns, recovered, count };
}
function hasSeqNear(seq, a, b, window = 3) {
  for (let i = 0; i < seq.length; i++) {
    if (seq[i] === b) {
      for (let j = i + 1; j <= i + window && j < seq.length; j++) {
        if (seq[j] === a) return true;
      }
    }
  }
  return false;
}

// =============================================================
// 星图考古（遗迹品图鉴系统）：
//   四卷固定藏品（每卷 6 件，抽卡式收集）+ 星痕传说品（限时稀有，独立轨道）+ 无终点主线引导线
// =============================================================

// 稀有度
export const RARITY_META = {
  common: { name: '普通', color: '#9ca3af', glow: 'rgba(156,163,175,0.3)' },
  rare: { name: '稀有', color: '#6fb4ff', glow: 'rgba(111,180,255,0.5)' },
  legendary: { name: '传说', color: '#ffd27f', glow: 'rgba(255,210,127,0.6)' },
};

// 遗址元信息（四卷 + 主题）
export const DIG_SITE_META = {
  Mind: { label: '思绪层', hex: '#6fb4ff', theme: '想清楚、做决定、复盘' },
  Body: { label: '活力层', hex: '#55e3bf', theme: '休息、充电、身体的诚实' },
  Spirit: { label: '心绪层', hex: '#b58bff', theme: '接住情绪、共情、联结' },
  Vocation: { label: '热望层', hex: '#ffc46b', theme: '把热望做成事、迈出第一步' },
};

// 四卷固定藏品库：每卷 6 件，每件有专属名称 + 固定解读（不再随机模板）。
// 结构：{ id, name, rarity, text }。rarity 分布：3 common + 2 rare + 1 legendary。
const RELIC_VOLUMES = {
  Mind: [
    { id: 'mind_1', name: '未寄出的信', icon: '💌', rarity: 'common', text: '你想过很多次要说清楚的话，最后都咽了回去。这封信，是你没寄出的、给自己看的那部分。' },
    { id: 'mind_2', name: '打结的线团', icon: '🧶', rarity: 'common', text: '一团解不开的思路，被反复拿起又放下。它证明：你不是没想，是想得太用力。' },
    { id: 'mind_3', name: '深夜的演算纸', icon: '📄', rarity: 'common', text: '你总在夜里把问题一遍遍推演，仿佛多算一次就能安心一点。' },
    { id: 'mind_4', name: '清醒的锚', icon: '⚓', rarity: 'rare', text: '再乱的念头里，你总有一根能落地的锚。它是你区别于"空转"的关键。' },
    { id: 'mind_5', name: '问到底的勇气', icon: '🧭', rarity: 'rare', text: '你不敢下结论，不是想不明白，而是想得太清楚，怕看清了要面对。' },
    { id: 'mind_6', name: '思维的星图', icon: '🗺️', rarity: 'legendary', text: '你的脑子里有一套别人看不见的地图。乱，却始终指向同一个你。' },
  ],
  Body: [
    { id: 'body_1', name: '没睡的夜里', icon: '🌙', rarity: 'common', text: '你总把"累"排在所有事后面。这件遗迹，记录了你一次次硬撑的样子。' },
    { id: 'body_2', name: '空掉的杯子', icon: '🥛', rarity: 'common', text: '你常常连喝水都忘记。身体在替你记着，你却很少回头看它。' },
    { id: 'body_3', name: '僵住的肩膀', icon: '🪨', rarity: 'common', text: '焦虑先在这里结块。它提醒你：你的身体，比你的脑子更早知道你累了。' },
    { id: 'body_4', name: '喘口气的缝隙', icon: '🍃', rarity: 'rare', text: '你其实知道怎么歇，只是不敢歇。找到这条缝，是身体最想要的。' },
    { id: 'body_5', name: '电量回充', icon: '🔋', rarity: 'rare', text: '真正让你恢复的，从不是睡多久，而是允许自己暂时"什么都不扛"。' },
    { id: 'body_6', name: '诚实的身体', icon: '🫀', rarity: 'legendary', text: '你的身体从不骗你。它先于一切，记录着你所有咽下去的疲惫。' },
  ],
  Spirit: [
    { id: 'spirit_1', name: '没哭出来的雨', icon: '🌧️', rarity: 'common', text: '很多眼泪被你忍住了。它们没消失，只是换了一种方式留在你身上。' },
    { id: 'spirit_2', name: '咽下的委屈', icon: '🍂', rarity: 'common', text: '你习惯先懂事、先理解别人，却常常忘了自己的委屈也值得被看见。' },
    { id: 'spirit_3', name: '深夜的情绪潮', icon: '🌊', rarity: 'common', text: '一到晚上，情绪就漫上来。它们有节律，像潮水，涨了又退。' },
    { id: 'spirit_4', name: '被接住的瞬间', icon: '🫂', rarity: 'rare', text: '总有一个时刻，你的难过被轻轻接住了。那一刻，你其实在被治愈。' },
    { id: 'spirit_5', name: '共情的天赋', icon: '🪞', rarity: 'rare', text: '你很容易感受到别人的情绪，这是天赋，也常常是你自己的负担。' },
    { id: 'spirit_6', name: '温柔的心绪', icon: '🫧', rarity: 'legendary', text: '你的心绪很深、很静，像潮水有自己的节律。它从不肤浅，只是不常被看见。' },
  ],
  Vocation: [
    { id: 'voc_1', name: '没迈出的那一步', icon: '🚪', rarity: 'common', text: '你曾站在起点前很久。迈不出去的那一步，不是懒，是怕。' },
    { id: 'voc_2', name: '半途的火焰', icon: '🔥', rarity: 'common', text: '很多事你起了头就熄灭。但那团火一直在，只是需要一点风。' },
    { id: 'voc_3', name: '想做的事清单', icon: '📋', rarity: 'common', text: '你心里有一张长长的清单。它越长，你越不敢开始第一件。' },
    { id: 'voc_4', name: '迈出第一步', icon: '👣', rarity: 'rare', text: '你其实知道，最难的是"开始"。一旦开始，你比谁都有劲。' },
    { id: 'voc_5', name: '被点亮的野心', icon: '💡', rarity: 'rare', text: '一旦认定了方向，你会燃烧。你缺的从来不是能力，是那句"开始"。' },
    { id: 'voc_6', name: '燃烧的热望', icon: '☄️', rarity: 'legendary', text: '你的热望不是一时的上头，是你最本真的力量。它一直在等你回头点燃。' },
  ],
};

// 星痕传说品（跨卷、限时稀有、独立轨道）——概率极低，挖到即"欧皇"
const RELIC_SIGILS = [
  { id: 'sigil_1', name: '最初的星尘', icon: '✨', rarity: 'legendary', text: '一切开始之前的那点微光。你忘了，但它一直在。' },
  { id: 'sigil_2', name: '未曾说的真话', icon: '🕯️', rarity: 'legendary', text: '有一句你从没说出口的真话，被你埋得很深。它等的是你，不是别人。' },
  { id: 'sigil_3', name: '逆流的勇气', icon: '🐟', rarity: 'legendary', text: '你曾在某个瞬间，逆着自己的惯性做了一个决定。那一次，你比你以为的更强。' },
  { id: 'sigil_4', name: '永恒的此刻', icon: '⏳', rarity: 'legendary', text: '某个普通得不能再普通的瞬间，其实是你人生里最珍贵的一块。' },
];

// 每卷藏品总数（用于图鉴进度）
export const VOLUME_SIZE = 6;
export const SIGIL_SIZE = RELIC_SIGILS.length;

// 读考古状态（安全）
function archState(g) {
  if (!g.archaeology) {
    g.archaeology = { layers: { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 }, discoveries: [], sigils: [], dug: 0 };
  }
  const a = g.archaeology;
  if (!a.layers) a.layers = { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 };
  if (!a.discoveries) a.discoveries = [];
  if (!a.sigils) a.sigils = [];
  return a;
}

// 取当前考古状态快照（供 UI 展示）
export function archaeologyState() {
  const g = loadGalaxy();
  return archState(g);
}

// 主导情绪（累计最多的星域）——用于主线引导
function dominantDomain(g) {
  const count = { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 };
  for (const m of g.moods || []) if (count[m.domain] != null) count[m.domain] += 1;
  let top = 'Mind', topN = -1;
  for (const k of DOMAIN_KEYS) if (count[k] > topN) { topN = count[k]; top = k; }
  return top;
}

// 挖掘一块遗址：消耗 1 层沉积，抽一件藏品（四卷固定藏品 或 星痕传说品）
// 返回 { ok, discovery, sigil, layer, newConstellation }
export function digAt(domain) {
  const g = loadGalaxy();
  const a = archState(g);
  if (!a.layers[domain] || a.layers[domain] <= 0) {
    return { ok: false, reason: 'empty', layer: a.layers };
  }

  // 消耗一层沉积
  a.layers[domain] -= 1;
  a.dug += 1;

  let discovery = null;
  let sigil = null;

  // 先判定是否抽中"星痕"传说品（低概率，约 4%）
  if (Math.random() < 0.04) {
    const remainSigils = RELIC_SIGILS.filter((s) => !a.sigils.includes(s.id));
    if (remainSigils.length > 0) {
      const pick = remainSigils[Math.floor(Math.random() * remainSigils.length)];
      sigil = { ...pick, rarityName: RARITY_META.legendary.name, domain: null, foundAt: Date.now() };
      a.sigils.push(pick.id);
    }
  }

  // 未抽中星痕 -> 从该卷未获得的固定藏品里抽一件
  if (!sigil) {
    const volume = RELIC_VOLUMES[domain] || RELIC_VOLUMES.Mind;
    const owned = a.discoveries.filter((d) => d.domain === domain).map((d) => d.relicId);
    const remain = volume.filter((r) => !owned.includes(r.id));
    if (remain.length > 0) {
      const pick = remain[Math.floor(Math.random() * remain.length)];
      discovery = {
        id: 'd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        relicId: pick.id,
        name: pick.name,
        icon: pick.icon,
        rarity: pick.rarity,
        rarityName: RARITY_META[pick.rarity].name,
        domain,
        domainLabel: DIG_SITE_META[domain].label,
        text: pick.text,
        foundAt: Date.now(),
      };
      a.discoveries.unshift(discovery);
    } else {
      // 该卷已集齐：给一个重复的星痕（保底，不让用户白挖）
      const anySigil = RELIC_SIGILS.find((s) => !a.sigils.includes(s.id)) || RELIC_SIGILS[0];
      if (!a.sigils.includes(anySigil.id)) {
        sigil = { ...anySigil, rarityName: RARITY_META.legendary.name, domain: null, foundAt: Date.now() };
        a.sigils.push(anySigil.id);
      }
    }
  }

  // 拼合检查：集齐一卷时，可能命名新星座
  const newConstellation = tryAssemble(g, a);

  write(g);
  return { ok: true, discovery, sigil, layer: a.layers, newConstellation, dug: a.dug };
}

// 图鉴进度：四卷各自收集进度 + 星痕收集 + 总完成度
export function relicProgress() {
  const g = loadGalaxy();
  const a = archState(g);
  const volumes = {};
  for (const k of DOMAIN_KEYS) {
    const owned = a.discoveries.filter((d) => d.domain === k).length;
    volumes[k] = { owned, total: VOLUME_SIZE, complete: owned >= VOLUME_SIZE };
  }
  const totalOwned = a.discoveries.length;
  const totalAll = VOLUME_SIZE * DOMAIN_KEYS.length;
  return {
    volumes,
    sigils: { owned: a.sigils.length, total: SIGIL_SIZE },
    totalOwned,
    totalAll,
    progress: Math.round((totalOwned / totalAll) * 100),
  };
}

// 主线引导线（无终点）：随图鉴深度持续递进的自我解读
export function mainlineText() {
  const g = loadGalaxy();
  const a = archState(g);
  const dom = dominantDomain(g);
  const meta = DIG_SITE_META[dom];
  const owned = a.discoveries.length;
  const sigilCount = a.sigils.length;
  // 深度分档：越挖越深（疗愈·被看见：栖在陪你认识、接纳自己）
  const depth = owned === 0 ? 0 : owned <= 3 ? 1 : owned <= 8 ? 2 : owned <= 15 ? 3 : 4;
  const lines = [
    `你的星图里，最厚的沉积是「${meta.label}」。那些没被说出口、也没被看见的情绪，都还埋在这里。挖开它，让栖陪你一起看看。`,
    `「${meta.label}」已经露出几件遗迹了。你不是在找答案，是在一点点把自己接回来。`,
    `你已经愿意看向「${meta.label}」了——那些反复出现、却不被你自己承认的感受，正被你亲手一件件接住。`,
    `越挖越深。${meta.theme}，这不是你的问题，是你一直默默扛着的方式。栖看见了。`,
    `你已经挖得很深了。${sigilCount > 0 ? `还触碰了 ${sigilCount} 枚星痕——那些连你自己都差点忘了的、珍贵的样子。` : '继续挖，那些最柔软、最真实的部分，还在更下面等你。'}`,
  ];
  return {
    domain: dom,
    label: meta.label,
    hex: meta.hex,
    text: lines[Math.min(depth, lines.length - 1)],
    owned,
    sigilCount,
    progress: relicProgress().progress,
  };
}

// 拼合：集齐一卷固定藏品时，触发命名新星座（若该卷对应的星座尚未命名）
function tryAssemble(g, a) {
  const progress = relicProgress();
  for (const domain of DOMAIN_KEYS) {
    if (progress.volumes[domain].complete) {
      const stats = buildStats(g);
      const c = resolveConstellation(stats);
      if (c && !g.constellations.some((x) => x.id === c.id)) {
        g.constellations.unshift({ ...c, at: Date.now() });
        return { constellation: c, domain };
      }
    }
  }
  return null;
}

// 兼容旧接口：返回 { found, text }，供 companion.js / GalaxyPanel / GalaxyPage 使用。
export function archaeology() {
  const m = mainlineText();
  if (m.owned > 0) {
    return { found: true, text: m.text };
  }
  const g = loadGalaxy();
  if ((g.stars || []).length >= 3) {
    return { found: true, text: `你的星空里已经有 ${g.stars.length} 颗因你而生的恒星了。你做过的事，比你以为的多。` };
  }
  return { found: false, text: '再多和我说说，我还在慢慢读懂你这片星空。' };
}

// ---- 创新1：星系做梦（离线反刍）----
export function maybeDream() {
  const g = loadGalaxy();
  const gapH = g.lastActiveAt ? (Date.now() - g.lastActiveAt) / 3600000 : 0;
  // 距上次活跃超过 6 小时且有素材，则生成一个未读的梦
  const hasUnseen = g.dreams.some((d) => !d.seen);
  if (!hasUnseen && gapH >= 6 && (g.moods || []).length >= 2) {
    const recentDomains = g.moods.slice(0, 3).map((m) => m.domain);
    const dream = { text: composeDream(recentDomains), at: Date.now(), seen: false };
    g.dreams.unshift(dream);
    if (g.dreams.length > 30) g.dreams.length = 30;
    write(g);
    return dream;
  }
  return g.dreams.find((d) => !d.seen) || null;
}
export function markDreamSeen() {
  const g = loadGalaxy();
  g.dreams = g.dreams.map((d) => ({ ...d, seen: true }));
  write(g);
}

// 测试/演示用：强制生成一个梦
export function forceDream() {
  const g = loadGalaxy();
  const recentDomains = (g.moods.slice(0, 3).map((m) => m.domain));
  const dream = { text: composeDream(recentDomains.length ? recentDomains : ['Mind', 'Spirit']), at: Date.now(), seen: false };
  g.dreams.unshift(dream);
  write(g);
  return dream;
}

// ---- 创新7：情绪天气预报 ----
export function weather() {
  return forecastMood(loadGalaxy().moods);
}

// ---- 创新3：漂流瓶 ----
export function sendBottle(text) {
  const g = loadGalaxy();
  g.sentBottles += 1;
  // 放出后，模拟「稍后收到别人的一颗」（真后端接入后换成真实互换）
  write(g);
  return g.sentBottles;
}
export function receiveBottle() {
  const g = loadGalaxy();
  const pool = [
    '今天我也很难，但我们都还在。',
    '熬过这阵子，我上次就是这么过来的。',
    '陌生人，愿你今晚睡个好觉。',
    '我也在深夜亮着，你不孤单。',
    '写下来会好一点，真的。',
  ];
  const text = pool[Math.floor(Math.random() * pool.length)];
  const bottle = { text, at: Date.now(), seen: false };
  g.bottles.unshift(bottle);
  if (g.bottles.length > 30) g.bottles.length = 30;
  write(g);
  return bottle;
}

// ---- 创新6 做深：可经营的恒星 ----

export function getStar(id) {
  return loadGalaxy().stars.find((s) => s.id === id) || null;
}

// 给恒星「续写」后续（这件事后来怎么样了）
export function addChapter(id, text) {
  const g = loadGalaxy();
  const st = g.stars.find((s) => s.id === id);
  if (!st) return null;
  st.chapters = st.chapters || [];
  st.chapters.unshift({ text: String(text || '').slice(0, 200), at: Date.now() });
  if (st.chapters.length > 30) st.chapters.length = 30;
  // 续写让该星域更亮（持续经营有回报）
  g.domains[st.domain] = clamp((g.domains[st.domain] || 0) + 4);
  write(g);
  return st;
}

// 把两颗恒星「连成一条线」（亲手织星座）；重复连则断开（toggle）
export function toggleLink(idA, idB) {
  if (idA === idB) return null;
  const g = loadGalaxy();
  const a = g.stars.find((s) => s.id === idA);
  const b = g.stars.find((s) => s.id === idB);
  if (!a || !b) return null;
  a.links = a.links || [];
  b.links = b.links || [];
  const linked = a.links.includes(idB);
  if (linked) {
    a.links = a.links.filter((x) => x !== idB);
    b.links = b.links.filter((x) => x !== idA);
  } else {
    a.links.push(idB);
    b.links.push(idA);
  }
  write(g);
  return { linked: !linked };
}

// 取所有连线（去重）供星图绘制
export function starLinks() {
  const g = loadGalaxy();
  const seen = new Set();
  const edges = [];
  for (const s of g.stars) {
    for (const to of s.links || []) {
      const key = [s.id, to].sort().join('|');
      if (!seen.has(key)) { seen.add(key); edges.push([s.id, to]); }
    }
  }
  return edges;
}

// ---- 汇总给 UI ----
export function galaxySummary() {
  const g = loadGalaxy();
  const stats = buildStats(g);
  const days = g.createdAt ? Math.max(1, Math.floor((Date.now() - g.createdAt) / 86400000) + 1) : 1;
  return {
    domains: g.domains,
    stars: g.stars,
    constellations: g.constellations,
    dreams: g.dreams,
    bottles: g.bottles,
    sentBottles: g.sentBottles,
    dominant: stats.dominant,
    days,
  };
}

// 手动诞生一颗恒星（用于「共鸣成星」：漂流瓶产生共鸣后长进星空）
export function addStar({ name, domain, origin, emotion }) {
  const g = loadGalaxy();
  const star = {
    id: 'st_' + Date.now().toString(36),
    name: name,
    domain,
    at: Date.now(),
    origin: origin || name,
    emotion,
    chapters: [],
    links: [],
  };
  g.stars.unshift(star);
  if (g.stars.length > 200) g.stars.length = 200;
  write(g);
  return star;
}
