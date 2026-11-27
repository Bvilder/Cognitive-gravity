// =============================================================
// storage.js —— 统一的 localStorage 封装（收口各 store 重复的 read/write）
// 用法：
//   const store = makeStore('cgc.xxx.v1', () => ({ a: 1, b: [] }));
//   store.read();            // 读（自动合并默认值、补缺失字段）
//   store.write(obj);        // 写（返回写入的对象）
// =============================================================

export function makeStore(key, defaultFactory) {
  const read = () => {
    try {
      const raw = window.localStorage.getItem(key);
      const def = defaultFactory();
      if (!raw) return def;
      const o = { ...def, ...JSON.parse(raw) };
      // 补全缺失字段（老存档可能缺新字段）
      for (const k of Object.keys(def)) {
        if (o[k] === undefined) o[k] = def[k];
      }
      return o;
    } catch {
      return defaultFactory();
    }
  };
  const write = (o) => {
    try { window.localStorage.setItem(key, JSON.stringify(o)); } catch {}
    return o;
  };
  return { read, write, key };
}
