// =============================================================
// practices.js —— 「慢下来」的三个练习记录
// 呼吸 / 身体扫描 / 5-4-3-2-1 着陆
// =============================================================
import { makeStore } from './storage.js';

const { read, write } = makeStore('cgc.practices.v1', () => ({ logs: [] }));

export const PRACTICES = {
  breathe: { id: 'breathe', name: '呼吸', icon: '◌', desc: '跟着节奏，把呼吸放慢。', color: '#5ac8aa' },
  relax: { id: 'relax', name: '渐进放松', icon: '◍', desc: '绷紧再松开，让身体真正卸下力气。', color: '#7fb8e0' },
  unload: { id: 'unload', name: '思绪清空', icon: '◎', desc: '写下盘旋的事，看着它飘远。', color: '#c8a0e0' },
};

export function logPractice(type, minutes = 1) {
  const s = read();
  s.logs = s.logs || [];
  s.logs.unshift({ type, minutes, at: Date.now() });
  if (s.logs.length > 200) s.logs.length = 200;
  write(s);
  return s.logs;
}

export function practiceLogs(type) {
  const s = read();
  return (s.logs || []).filter((l) => !type || l.type === type);
}

export function practiceCount(type) {
  return practiceLogs(type).length;
}

export function practiceMinutes() {
  return (read().logs || []).reduce((sum, l) => sum + (l.minutes || 0), 0);
}

// 最近一次练习
export function lastPractice() {
  return (read().logs || [])[0] || null;
}
