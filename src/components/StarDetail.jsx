import React, { useState } from 'react';
import { DOMAINS } from '../logic/galaxy.js';
import { addChapter, getStar } from '../logic/galaxyStore.js';

function fmt(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 恒星详情：回看诞生那天的原话 + 续写「后来怎么样了」+ 连线入口（创新6 做深）
// props: starId, onClose, onChanged, onConnect(starId)
export default function StarDetail({ starId, onClose, onChanged, onConnect }) {
  const [star, setStar] = useState(() => getStar(starId));
  const [draft, setDraft] = useState('');
  if (!star) return null;
  const c = DOMAINS[star.domain];

  const save = () => {
    const t = draft.trim();
    if (!t) return;
    const updated = addChapter(star.id, t);
    setStar({ ...updated });
    setDraft('');
    onChanged?.();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
      <div className="glass-deep animate-sheet-up relative max-h-[80vh] w-full max-w-[460px] overflow-y-auto rounded-t-3xl p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-3xl sm:animate-pop-scale" style={{ position: 'relative', boxShadow: `0 0 50px ${c.hex}33` }}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

        {/* 恒星头 */}
        <div className="mb-4 flex items-center gap-3">
          <span className="h-5 w-5 shrink-0 rounded-full" style={{ background: `radial-gradient(circle at 40% 35%, #fff, ${c.hex})`, boxShadow: `0 0 16px ${c.hex}` }} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-bold text-gray-100">{star.name}</div>
            <div className="text-[11px]" style={{ color: c.hex }}>{c.label}星域 · {fmt(star.at)}</div>
          </div>
        </div>

        {/* 诞生那天的原话 */}
        <div className="mb-4 rounded-2xl px-4 py-3" style={{ border: `1px solid ${c.hex}33`, background: `${c.hex}10` }}>
          <div className="mb-1 text-[10px] font-semibold tracking-widest text-gray-400">它诞生的那一刻，你说</div>
          <p className="text-[14px] leading-relaxed text-gray-100">“{star.origin || star.name}”</p>
        </div>

        {/* 后续续写时间线 */}
        <div className="mb-3">
          <div className="mb-2 text-[12px] font-semibold text-gray-200">这颗星后来的故事</div>
          {(star.chapters && star.chapters.length) ? (
            <div className="flex flex-col gap-2">
              {star.chapters.map((ch, i) => (
                <div key={i} className="rounded-xl px-3 py-2" style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.04)' }}>
                  <p className="text-[13px] leading-relaxed text-gray-200">{ch.text}</p>
                  <div className="mt-1 text-[10px] text-gray-500">{fmt(ch.at)}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-gray-500">还没有后续。过些天回来，写下这件事后来怎么样了——它会让这颗星更亮。</p>
          )}
        </div>

        {/* 续写输入 */}
        <div className="mb-4 flex items-center gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            placeholder="这件事后来…"
            className="min-w-0 flex-1 rounded-xl bg-black/20 px-3 py-2 text-[13px] text-gray-100 placeholder:text-gray-500 focus:outline-none"
            style={{ border: '1px solid rgba(255,255,255,0.1)' }}
          />
          <button onClick={save} disabled={!draft.trim()} className="shrink-0 rounded-xl px-3 py-2 text-[13px] font-semibold text-gray-100 transition active:scale-95 disabled:opacity-40" style={{ border: `1px solid ${c.hex}66`, background: `${c.hex}22` }}>
            续写
          </button>
        </div>

        <div className="flex gap-2">
          <button onClick={() => onConnect?.(star.id)} className="flex-1 rounded-2xl py-2.5 text-[13px] font-semibold text-gray-100" style={{ border: `1px solid ${c.hex}55`, background: `${c.hex}18` }}>
            ✧ 把它连向另一颗星
          </button>
          <button onClick={onClose} className="rounded-2xl px-4 py-2.5 text-[13px] text-gray-400 glass">关闭</button>
        </div>
      </div>
    </div>
  );
}
