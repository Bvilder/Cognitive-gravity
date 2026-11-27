// =============================================================
// moodStats.js —— 心情日志的统计层（热力图 / 趋势 / 月度小结 / 场景标签）
// 全部基于 galaxy.moods 的真实记录，确定性计算。
// =============================================================
import { loadGalaxy } from './galaxyStore.js';
import { makeStore } from './storage.js';

const DAY = 86400000;
const { read, write } = makeStore('cgc.moodtags.v1', () => ({ byDay: {} }));

function dateKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const TONE = {
  happy: 1, neutral: 0.5, anxious: -0.5, tired: -0.6,
  sad: -1, angry: -0.8, lost: -0.7,
};

// ---------- 场景标签（可选，记录时打标签）----------
export function addSceneTag(tag) {
  const st = read();
  const k = dateKey(Date.now());
  st.byDay = st.byDay || {};
  st.byDay[k] = st.byDay[k] || [];
  if (tag && !st.byDay[k].includes(tag)) st.byDay[k].push(tag);
  write(st);
  return st.byDay[k];
}
export function sceneTagsOf(ts) {
  return read().byDay?.[dateKey(ts)] || [];
}
export function allSceneTags() {
  const st = read();
  const counts = {};
  for (const tags of Object.values(st.byDay || {})) {
    for (const t of tags) counts[t] = (counts[t] || 0) + 1;
  }
  return Object.entries(counts).map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
}

// ---------- 年度热力图（约 26 周，按周×星期排列）----------
export function heatmapData(weeks = 26) {
  const g = loadGalaxy();
  const moods = g.moods || [];
  const byDay = {};
  for (const m of moods) {
    const k = dateKey(m.at);
    if (!byDay[k]) byDay[k] = { count: 0, toneSum: 0 };
    byDay[k].count += 1;
    byDay[k].toneSum += (TONE[m.emotion] ?? 0);
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // 从今天往前推 weeks*7 天，对齐到周日
  const start = new Date(today.getTime() - (weeks * 7 - 1) * DAY);
  start.setDate(start.getDate() - start.getDay());

  const out = [];
  for (let w = 0; w < weeks; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(start.getTime() + (w * 7 + d) * DAY);
      const k = dateKey(day);
      const info = byDay[k];
      const future = day > today;
      week.push({
        key: k,
        date: `${day.getMonth() + 1}/${day.getDate()}`,
        count: info?.count || 0,
        avgTone: info ? info.toneSum / info.count : 0,
        future,
      });
    }
    out.push(week);
  }
  return out;
}

// ---------- 近 N 天趋势（每天：记录数 + 平均情绪倾向）----------
export function trendData(days = 30) {
  const g = loadGalaxy();
  const moods = g.moods || [];
  const byDay = {};
  for (const m of moods) {
    const k = dateKey(m.at);
    if (!byDay[k]) byDay[k] = { count: 0, toneSum: 0 };
    byDay[k].count += 1;
    byDay[k].toneSum += (TONE[m.emotion] ?? 0);
  }
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * DAY);
    const k = dateKey(d);
    const info = byDay[k];
    out.push({
      key: k,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      count: info?.count || 0,
      tone: info ? info.toneSum / info.count : null,
    });
  }
  return out;
}

// ---------- 月度小结（真实统计，不是 AI 诗句）----------
export function monthlySummary() {
  const g = loadGalaxy();
  const moods = g.moods || [];
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const thisMonth = moods.filter((m) => m.at >= monthStart);
  const prevMonth = moods.filter((m) => m.at >= prevStart && m.at < monthStart);

  const dist = (arr) => {
    const d = { positive: 0, calm: 0, negative: 0 };
    for (const m of arr) {
      if (m.emotion === 'happy') d.positive++;
      else if (m.emotion === 'neutral') d.calm++;
      else d.negative++;
    }
    return d;
  };
  const cur = dist(thisMonth), prev = dist(prevMonth);
  const recovered = (cur.positive + cur.calm) - (prev.positive + prev.calm);
  return {
    month: `${now.getMonth() + 1}月`,
    total: thisMonth.length,
    positive: cur.positive,
    calm: cur.calm,
    negative: cur.negative,
    pctPositive: thisMonth.length ? Math.round((cur.positive / thisMonth.length) * 100) : 0,
    pctCalm: thisMonth.length ? Math.round((cur.calm / thisMonth.length) * 100) : 0,
    pctNegative: thisMonth.length ? Math.round((cur.negative / thisMonth.length) * 100) : 0,
    recoveredDelta: recovered,
  };
}
