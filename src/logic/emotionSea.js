// =============================================================
// emotionSea.js —— 心绪之灵·汐的「情绪海」数据层（深版）
// 四层：
//   1) 潮汐日历：最近 7 天情绪涨落可视化 + 汐对最低点的追问
//   2) 情绪标本图鉴：把反复出现的模糊情绪命名成标本（对标考古遗迹品）
//   3) 梦档案：情绪大波动后汐做的梦，会回看标本、持续深入（可累积）
//   4) 双人联结：感受 TA 的情绪解读 + 关心建议（配合 companionLink）
// =============================================================
import { loadGalaxy } from './galaxyStore.js';
import { DOMAINS, DOMAIN_KEYS } from './galaxy.js';
import { makeStore } from './storage.js';

const KEY = 'cgc.emotionsea.v1';

const DEFAULT = () => ({
  specimens: [],     // 情绪标本图鉴：已命名情绪 id[]
  dreams: [],        // 梦档案 [{ at, text, emotion }]
  lastDreamAt: 0,
});

const { read, write } = makeStore(KEY, DEFAULT);

// —— 情绪标本库（每件 = 一种反复出现的情绪，名字 + emoji + 共情解读）——
export const EMOTION_SPECIMENS = [
  { id: 'spec_mon', name: '周一焦虑', icon: '😰', emotion: 'anxious', text: '每到周一，那种"又要开始扛了"的感觉就来了。它不是矫情，是身体在提前紧张。' },
  { id: 'spec_late', name: '深夜的委屈', icon: '🥺', emotion: 'sad', text: '一到深夜，白天压下去的委屈就浮上来。你习惯了在没人的时候才敢难过。' },
  { id: 'spec_burn', name: '撑不住的累', icon: '🪫', emotion: 'tired', text: '你常说自己累，但很少真的停下来。这句"累"背后，是很多没说出口的硬撑。' },
  { id: 'spec_angry', name: '说不出口的气', icon: '😤', emotion: 'angry', text: '有些气你不敢发，怕伤人、怕显得不体面。于是它们都变成了对自己的内耗。' },
  { id: 'spec_lost', name: '空落落的感觉', icon: '🌫️', emotion: 'lost', text: '偶尔会觉得心里空空的，说不上为什么。那不是"矫情"，是你在想念某种缺失。' },
  { id: 'spec_happy', name: '偷着乐的瞬间', icon: '🥳', emotion: 'happy', text: '你开心的时候，反而会有点不好意思。但那些偷着乐的瞬间，才是最真的你。' },
  { id: 'spec_overthink', name: '想太多的夜', icon: '🌀', emotion: 'anxious', text: '白天没想完的事，夜里全跑出来了。你不是想太多，你是太想把每件事都做好。' },
  { id: 'spec_numb', name: '说不出的闷', icon: '🪞', emotion: 'neutral', text: '有时候什么情绪都没有，只剩一种闷闷的、说不出的感觉。那不是麻木，是情绪太满、需要慢慢流出来。' },
];
export const SPECIMEN_SIZE = EMOTION_SPECIMENS.length;

// —— 情绪 -> 标本匹配：从一句话里识别出的情绪，对应哪个标本 ——
function matchSpecimens(emotion, existing) {
  return EMOTION_SPECIMENS.filter((s) => s.emotion === emotion && !existing.includes(s.id));
}

// 记录一次情绪，尝试命名成「情绪标本」
// ★ 落地化：确定性命名——识别到某种情绪，就必然命名成对应标本（去掉随机，
//   让「聊到情绪 → 得到标本」成为可预期的因果，增强养成感）。
export function recordEmotion(emotion, text) {
  const o = read();
  const candidates = matchSpecimens(emotion, o.specimens);
  if (candidates.length > 0) {
    const pick = candidates[0];
    o.specimens.unshift(pick.id);
    write(o);
    return { specimen: pick };
  }
  return { specimen: null };
}

// 情绪大波动后，汐做一个「梦」（会回看标本、说更深的话）
const DREAM_SEEDS = [
  (spec) => `汐梦见，你白天压下去的那点「${spec}」，夜里化成了一片海。海很静，像是在等你去看它。`,
  (spec) => `梦里有你反复出现的那种感受——「${spec}」。汐想告诉你：它一直在，不是要缠着你，是要你抱抱它。`,
  (spec) => `汐梦见你把「${spec}」轻轻放在手心。原来它那么轻，你一直把它想得太重了。`,
];
export function composeSpiritDream(emotion) {
  const o = read();
  const spec = o.specimens.length > 0
    ? EMOTION_SPECIMENS.find((s) => s.id === o.specimens[0])?.name || '说不清的感受'
    : '说不清的感受';
  const tpl = DREAM_SEEDS[Math.floor(Math.random() * DREAM_SEEDS.length)];
  const dream = { at: Date.now(), emotion, text: tpl(spec) };
  o.dreams.unshift(dream);
  if (o.dreams.length > 30) o.dreams.length = 30;
  o.lastDreamAt = Date.now();
  write(o);
  return dream;
}

// 潮汐日历：最近 7 天的情绪涨落
export function tideCalendar() {
  const g = loadGalaxy();
  const moods = g.moods || [];
  const now = Date.now();
  const DAY = 86400000;
  // 生成最近 7 天（含今天）的格子
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const start = now - i * DAY;
    const end = now - (i - 1) * DAY;
    const inDay = moods.filter((m) => m.at >= start && m.at < end);
    // 涨落值：happy/neutral +，sad/angry/tired/anxious/lost -
    let tide = 0.5; // 中性
    for (const m of inDay) {
      if (m.emotion === 'happy') tide += 0.18;
      else if (m.emotion === 'neutral') tide += 0.08;
      else if (m.emotion === 'sad' || m.emotion === 'angry') tide -= 0.15;
      else if (m.emotion === 'tired' || m.emotion === 'anxious' || m.emotion === 'lost') tide -= 0.12;
    }
    tide = Math.max(0.05, Math.min(1, tide));
    const d = new Date(start);
    days.push({
      date: `${d.getMonth() + 1}/${d.getDate()}`,
      weekday: '日一二三四五六'[d.getDay()],
      tide,
      count: inDay.length,
      lowest: inDay.some((m) => m.emotion === 'sad' || m.emotion === 'angry' || m.emotion === 'lost'),
    });
  }
  return days;
}

// 汐对最低点的追问
export function tideInsight() {
  const days = tideCalendar();
  const lowest = days.reduce((a, b) => (a.tide < b.tide ? a : b), days[0]);
  if (lowest.tide < 0.35) {
    return { found: true, text: `你「${lowest.date}」的浪特别低。那天，是不是发生了什么你没说出口的事？汐想知道。` };
  }
  if (lowest.count === 0) {
    return { found: false, text: '这几天你都没怎么说话。汐有点想你。' };
  }
  return { found: false, text: '你的情绪海这几天还算平静。汐一直在，随时听你说。' };
}

// 汐的完整状态（能力面板用）
export function spiritSeaState() {
  const o = read();
  return {
    specimens: o.specimens,
    specimenTotal: SPECIMEN_SIZE,
    dreams: o.dreams,
    lastDreamAt: o.lastDreamAt,
    tide: tideCalendar(),
    insight: tideInsight(),
  };
}

// 汐的问候（随标本收集数进化）
export function spiritSeaLine() {
  const st = spiritSeaState();
  const n = st.specimens.length;
  if (n === 0) return '你的情绪，汐都接得住。哪怕你说不清，也没关系。';
  if (n < 3) return `我已经帮你认出了 ${n} 种情绪。原来你心里，住着这么多不一样的感受。`;
  if (n < 6) return `越来越多的情绪被你看见、被命名了。这就是在慢慢理解自己。`;
  return '你的情绪海，已经丰富得像一片真正的星空了。汐都记着。';
}
