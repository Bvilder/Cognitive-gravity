// =============================================================
// achievements.js —— 跨功能成就 / 奖励体系
// 把四个功能 + 星系联动串成一条成长线：记录、坚持、行动、照顾自己都会解锁成就。
// 解锁后可领取「奖励」——点亮一颗专属恒星 / 获得星灵的一句话。
// =============================================================
import { makeStore } from './storage.js';
import { loadGalaxy } from './galaxyStore.js';
import { wishState } from './wish.js';
import { practiceCount } from './practices.js';
import { relationshipState } from './relationship.js';
import { careStreak } from './bodyCare.js';

const { read, write } = makeStore('cgc.achievements.v1', () => ({
  unlocked: {},   // id -> timestamp
  claimed: {},    // id -> timestamp
}));

// 成就定义：condition(ctx) 返回 true 即达成
export const ACHIEVEMENTS = [
  {
    id: 'first_mood', name: '第一笔', icon: '◌', hex: '#a794cf',
    desc: '记下第一条心情', reward: '栖说：记下了，这就是往前走的第一步。',
    condition: (c) => c.moodCount >= 1,
  },
  {
    id: 'mood_7', name: '七日潮汐', icon: '◍', hex: '#8fa4d4',
    desc: '记录心情满 7 天', reward: '一片新的星域被点亮。',
    condition: (c) => c.moodDays >= 7,
  },
  {
    id: 'mood_30', name: '月之节律', icon: '◉', hex: '#e0b46e',
    desc: '记录心情满 30 天', reward: '一颗恒星因你的坚持而诞生。',
    condition: (c) => c.moodDays >= 30,
  },
  {
    id: 'goal_first', name: '第一步', icon: '◆', hex: '#e0b46e',
    desc: '完成第一个目标', reward: '焰说：总算干了件像样的，别得意，继续。',
    condition: (c) => c.doneGoals >= 1,
  },
  {
    id: 'goal_5', name: '行动派', icon: '◇', hex: '#ffbe69',
    desc: '完成 5 个目标', reward: '你的星系多了 5 颗恒星。',
    condition: (c) => c.doneGoals >= 5,
  },
  {
    id: 'practice_5', name: '慢下来的人', icon: '◌', hex: '#7fb8e0',
    desc: '完成 5 次练习', reward: '眠说：你终于肯歇一歇了。',
    condition: (c) => c.practices >= 5,
  },
  {
    id: 'rest_7', name: '好好待自己', icon: '◍', hex: '#5ac8aa',
    desc: '休息打卡连续 7 天', reward: '一片温柔的绿光铺满你的星系。',
    condition: (c) => c.restStreak >= 7,
  },
  {
    id: 'bond_10', name: '两个人', icon: '◈', hex: '#6fa5e6',
    desc: '记下 10 个共同时刻', reward: '汐说：你们的星图，越来越暖了。',
    condition: (c) => c.moments >= 10,
  },
  {
    id: 'star_5', name: '造星者', icon: '✦', hex: '#b496ff',
    desc: '星系里诞生 5 颗恒星', reward: '你的星空，已经很亮了。',
    condition: (c) => c.stars >= 5,
  },
];

function context() {
  const g = loadGalaxy();
  const w = wishState();
  return {
    moodCount: (g.moods || []).length,
    moodDays: new Set((g.moods || []).map((m) => new Date(m.at).toDateString())).size,
    stars: (g.stars || []).length,
    doneGoals: w.doneCount || 0,
    practices: ['breathe', 'relax', 'unload'].reduce((s, k) => s + practiceCount(k), 0),
    restStreak: careStreak(),
    moments: relationshipState().count,
  };
}

// 重新计算所有成就的达成状态；返回本次「新达成」的成就列表
export function syncAchievements() {
  const ctx = context();
  const st = read();
  const newly = [];
  for (const a of ACHIEVEMENTS) {
    if (!st.unlocked[a.id] && a.condition(ctx)) {
      st.unlocked[a.id] = Date.now();
      newly.push(a);
    }
  }
  if (newly.length) write(st);
  return newly;
}

// 当前进度（给成就列表展示用）
export function achievementList() {
  const ctx = context();
  const st = read();
  return ACHIEVEMENTS.map((a) => ({
    ...a,
    unlocked: !!st.unlocked[a.id],
    claimed: !!st.claimed[a.id],
    unlockedAt: st.unlocked[a.id],
  }));
}

export function claimAchievement(id) {
  const st = read();
  st.claimed[id] = Date.now();
  write(st);
  return achievementList();
}
