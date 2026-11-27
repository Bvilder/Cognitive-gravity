// =============================================================
// insights.js —— 洞察档案（基于真实记录的确定性模式分析）
// 不再是抽卡考古：系统从你记录过的情绪里，用规则找出真实存在的模式。
// 每条洞察 = 结论 + 证据（真实统计）+ 建议行动 + 状态。
// =============================================================
import { loadGalaxy } from './galaxyStore.js';
import { makeStore } from './storage.js';

const KEY = 'cgc.insights.v1';
// 已读/已尝试状态（洞察本身由规则实时算出，这里只存用户对它的处理状态）
const { read, write } = makeStore(KEY, () => ({ statuses: {}, seenAt: {} }));

const DAY = 86400000;
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const EMOTION_LABEL = {
  anxious: '焦虑', tired: '疲惫', sad: '低落', angry: '烦躁',
  lost: '迷茫', happy: '开心', neutral: '平静',
};

function dateKey(ts) { return new Date(ts).toDateString(); }
function weekdayOf(ts) { return new Date(ts).getDay(); }

// ---------- 规则：每条规则基于真实记录产出 0 或 1 条洞察 ----------

// 规则1：疲惫累积——最近 14 天里，疲惫记录 >= 3 次
function ruleFatigueBuildup(moods) {
  const cutoff = Date.now() - 14 * DAY;
  const recent = moods.filter((m) => m.at >= cutoff);
  const tired = recent.filter((m) => m.emotion === 'tired');
  if (tired.length < 3) return null;
  const byDay = {};
  for (const m of tired) byDay[dateKey(m.at)] = (byDay[dateKey(m.at)] || 0) + 1;
  const busiestDay = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];
  return {
    id: 'fatigue_buildup',
    tag: '身体',
    title: '疲惫在累积，不是偶然',
    evidence: `最近 14 天你记录了 ${tired.length} 次疲惫${busiestDay[1] > 1 ? `，其中有一天就记了 ${busiestDay[1]} 次` : ''}。`,
    action: '挑一天，提前 30 分钟放下手上的事',
    hex: '#55e3bf',
  };
}

// 规则2：周中规律——某负面情绪集中在某星期几（该星期几占比 >= 50% 且总数 >= 3）
function ruleWeekdayPattern(moods) {
  const cutoff = Date.now() - 28 * DAY;
  const recent = moods.filter((m) => m.at >= cutoff);
  const negative = recent.filter((m) => ['tired', 'anxious', 'sad', 'angry', 'lost'].includes(m.emotion));
  if (negative.length < 3) return null;
  const byWeekday = {};
  for (const m of negative) {
    const w = weekdayOf(m.at);
    byWeekday[w] = (byWeekday[w] || 0) + 1;
  }
  const top = Object.entries(byWeekday).sort((a, b) => b[1] - a[1])[0];
  const [w, count] = top;
  if (count / negative.length < 0.5) return null;
  return {
    id: 'weekday_pattern',
    tag: '节奏',
    title: `${WEEKDAYS[w]}是你的低谷日`,
    evidence: `最近 4 周，你有 ${count}/${negative.length} 次负面记录出现在${WEEKDAYS[w]}。`,
    action: `把${WEEKDAYS[w]}的一件事，挪到别的日子`,
    hex: '#6fb4ff',
  };
}

// 规则3：情绪传导——疲惫后 24 小时内出现低落/焦虑
function ruleEmotionChain(moods) {
  const ordered = [...moods].sort((a, b) => a.at - b.at); // 时间升序
  let chain = 0;
  for (let i = 0; i < ordered.length - 1; i++) {
    if (ordered[i].emotion === 'tired') {
      const next = ordered.slice(i + 1).find((m) => m.at - ordered[i].at <= DAY);
      if (next && ['sad', 'anxious', 'lost'].includes(next.emotion)) chain++;
    }
  }
  if (chain < 2) return null;
  return {
    id: 'emotion_chain',
    tag: '关联',
    title: '累了之后，心情容易跟着掉',
    evidence: `有 ${chain} 次，你在记录疲惫后的一天里，又记下了低落或焦虑。`,
    action: '累的那天，先安排休息，再处理情绪',
    hex: '#b496ff',
  };
}

// 规则4：积极累积——开心/平静记录占比在最近 7 天提升
function rulePositiveTrend(moods) {
  const now = Date.now();
  const last7 = moods.filter((m) => m.at >= now - 7 * DAY);
  const prev7 = moods.filter((m) => m.at >= now - 14 * DAY && m.at < now - 7 * DAY);
  if (last7.length < 3 || prev7.length < 3) return null;
  const positive = (arr) => arr.filter((m) => ['happy', 'neutral'].includes(m.emotion)).length / arr.length;
  const pLast = positive(last7), pPrev = positive(prev7);
  if (pLast - pPrev < 0.2) return null;
  return {
    id: 'positive_trend',
    tag: '变化',
    title: '这一周，你的状态在变好',
    evidence: `最近 7 天，平静和开心占 ${Math.round(pLast * 100)}%，比前一周多了 ${Math.round((pLast - pPrev) * 100)} 个百分点。`,
    action: '想想这一周做对了什么，把它留下来',
    hex: '#ffbe69',
  };
}

// 规则5：记录习惯——连续记录天数
function ruleRecordHabit(moods) {
  if (moods.length < 5) return null;
  const days = [...new Set(moods.map((m) => dateKey(m.at)))].sort();
  let streak = 1, best = 1;
  for (let i = 1; i < days.length; i++) {
    const gap = (new Date(days[i]) - new Date(days[i - 1])) / DAY;
    if (gap <= 1.5) { streak++; best = Math.max(best, streak); }
    else streak = 1;
  }
  if (best < 3) return null;
  return {
    id: 'record_habit',
    tag: '习惯',
    title: `你有过连续 ${best} 天的记录`,
    evidence: `在记录心情这件事上，你最长坚持过 ${best} 天。这份自我关注本身，就是变化。`,
    action: '保持节奏，哪怕一天只记一句',
    hex: '#9ca3af',
  };
}

const RULES = [ruleFatigueBuildup, ruleWeekdayPattern, ruleEmotionChain, rulePositiveTrend, ruleRecordHabit];

// ---------- 对外接口 ----------

// 取所有洞察（实时基于记录算出）
export function allInsights() {
  const g = loadGalaxy();
  const moods = g.moods || [];
  const base = RULES.map((r) => r(moods)).filter(Boolean);
  const st = read();
  return base.map((x) => ({
    ...x,
    status: st.statuses?.[x.id] || 'new', // new | read | tried
  }));
}

// 概览数字
export function insightOverview() {
  const g = loadGalaxy();
  const moods = g.moods || [];
  const days = new Set(moods.map((m) => dateKey(m.at))).size;
  const insights = allInsights();
  return {
    days,
    entries: moods.length,
    patterns: insights.length,
    unread: insights.filter((x) => x.status === 'new').length,
  };
}

export function setInsightStatus(id, status) {
  const st = read();
  st.statuses = st.statuses || {};
  st.statuses[id] = status;
  st.seenAt = st.seenAt || {};
  st.seenAt[id] = Date.now();
  write(st);
  return allInsights();
}
