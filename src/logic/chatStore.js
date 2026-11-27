// =============================================================
// chatStore.js —— 每个星灵的对话持久化（localStorage）
// 让「长对话」真正成立：关掉浮层 / 刷新页面后，回来还能接着上次聊。
// 每个星灵独立存一份消息数组，超出上限从最早的消息开始丢（保留最近上下文）。
// =============================================================
import { makeStore } from './storage.js';

const KEY = 'cgc.chat.v1';
const MAX = 120; // 每个星灵保留最近 120 条消息（约 60 轮），足够长又不撑爆 localStorage

const DEFAULT = () => ({
  Mind: [], Body: [], Spirit: [], Vocation: [],
});

const { read, write } = makeStore(KEY, DEFAULT);

// 读取某星灵的完整对话；老存档缺字段时回退为空数组
export function loadChat(domain) {
  const all = read();
  return Array.isArray(all[domain]) ? all[domain] : [];
}

// 整体替换某星灵的对话（自动裁剪到上限）
export function saveChat(domain, messages) {
  const all = read();
  const list = Array.isArray(messages) ? messages : [];
  all[domain] = list.slice(-MAX).map((m) => ({
    role: m.role === 'me' ? 'me' : 'ai',
    text: String(m.text || ''),
    at: m.at || Date.now(),
  }));
  return write(all);
}

// 追加一条消息
export function appendChat(domain, message) {
  return saveChat(domain, [...loadChat(domain), message]);
}

// 清空某星灵的对话（UI 上的「重新开始」）
export function clearChat(domain) {
  const all = read();
  all[domain] = [];
  return write(all);
}
