// =============================================================
// session.js —— 会话/退出管理（给不同朋友轮流测试用）
// 一键清空本机所有星空数据，让下一个人从「初识」重新开始。
// =============================================================
// 退出当前星空：清空本机所有 cgc.* 数据（含漂流瓶、星灵关系值等）。
// 动态遍历 localStorage 而非维护固定 key 列表，确保任何数据都不遗漏。
export function resetSession() {
  try {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.indexOf('cgc.') === 0) keys.push(k);
    }
    for (const k of keys) {
      try { window.localStorage.removeItem(k); } catch {}
    }
  } catch { /* 隐私模式 / SSR 下静默失败 */ }
}
