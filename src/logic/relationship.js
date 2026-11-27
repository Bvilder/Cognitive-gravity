// =============================================================
// relationship.js —— 关系星图（汐 / Spirit）
// 你和重要的人共同经营的星系：记录共同时刻 → 长出共同星球。
// 汐负责共情地读关系里的温度（陪你感受，也陪你看清）。
// =============================================================
import { makeStore } from './storage.js';

const { read, write } = makeStore('cgc.relationship.v1', () => ({
  person: null,        // { name, relation }
  moments: [],         // [{ id, text, at, mood }]
}));

export function relationshipState() {
  const s = read();
  return { person: s.person, moments: s.moments || [], count: (s.moments || []).length };
}

export function setPerson(name, relation) {
  const s = read();
  s.person = { name: String(name || '').slice(0, 12), relation: String(relation || '').slice(0, 12) };
  write(s);
  return s.person;
}

export function addMoment(text, mood = 'warm') {
  const s = read();
  s.moments = s.moments || [];
  s.moments.unshift({
    id: 'm_' + Date.now().toString(36),
    text: String(text || '').slice(0, 200),
    mood,
    at: Date.now(),
  });
  if (s.moments.length > 100) s.moments.length = 100;
  write(s);
  return s.moments;
}

export function removeMoment(id) {
  const s = read();
  s.moments = (s.moments || []).filter((m) => m.id !== id);
  write(s);
  return s.moments;
}

// 汐的共情观察（基于真实记录）
export function relationshipInsight() {
  const s = read();
  const moments = s.moments || [];
  if (!s.person) return { line: '还没写下那个人。先告诉我，你想和谁一起看这片星空。', mode: 'empty' };
  if (moments.length < 3) {
    return { line: `你记下了和${s.person.name}的 ${moments.length} 个时刻。再多一些，我才能看清些。`, mode: 'gathering' };
  }
  // 统计情绪倾向
  const moodCount = {};
  for (const m of moments) moodCount[m.mood] = (moodCount[m.mood] || 0) + 1;
  const dominant = Object.entries(moodCount).sort((a, b) => b[1] - a[1])[0];
  const labels = { warm: '温暖', calm: '平静', tense: '紧绷', mixed: '复杂' };
  const freq = Math.round(dominant[1] / moments.length * 100);
  // 最近记录间隔
  const days = moments.length > 1 ? Math.round((moments[0].at - moments[1].at) / 86400000) : 0;
  return {
    line: `这 ${moments.length} 个时刻里，有 ${freq}% 是「${labels[dominant[0]] || dominant[0]}」的。你和小${s.person.name}之间，${labels[dominant[0]] === '温暖' || labels[dominant[0]] === '平静' ? '有一种稳定的温度。' : '有些东西值得再看清一点。'}`,
    mode: 'insight',
    dominant: dominant[0],
    freq,
  };
}

export const MOMENT_MOODS = [
  { id: 'warm', label: '温暖' },
  { id: 'calm', label: '平静' },
  { id: 'tense', label: '紧绷' },
  { id: 'mixed', label: '复杂' },
];
