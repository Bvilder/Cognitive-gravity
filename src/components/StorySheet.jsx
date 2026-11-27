import React, { useState, useMemo, useEffect } from 'react';
import { SPIRITS } from '../logic/spirits.js';
import { chaptersOf, paragraphs } from '../logic/stories.js';

// =============================================================
// StorySheet —— 星灵背景故事阅读弹层
// 从聊天界面「故事」小按钮打开。全部章节开放，可切章、滚动阅读。
// props: domain, onClose
// =============================================================
export default function StorySheet({ domain, onClose }) {
  const sp = SPIRITS[domain] || SPIRITS.Mind;
  const chapters = useMemo(() => chaptersOf(domain), [domain]);
  const [active, setActive] = useState(0);
  const chapter = chapters[active];

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const go = (i) => {
    if (i < 0 || i >= chapters.length) return;
    setActive(i);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div
        className="animate-sheet-up relative flex h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-t-3xl sm:h-[86vh] sm:animate-pop-scale sm:rounded-3xl"
        style={{
          background: 'rgba(9,13,26,0.94)',
          border: `1px solid ${sp.hex}55`,
          boxShadow: `0 0 80px ${sp.hex}30`,
          backdropFilter: 'blur(24px)',
        }}
      >
        {/* 头部 */}
        <div
          className="panel-head-glow shrink-0 px-4 py-3"
          style={{ borderBottom: `1px solid ${sp.hex}22`, ['--head-glow']: `${sp.hex}22` }}
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
              style={{ color: '#0b0e1c', background: `radial-gradient(circle at 40% 35%, #fff, ${sp.hex})`, boxShadow: `0 0 14px ${sp.hex}aa` }}
            >
              {sp.name}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-bold" style={{ color: sp.hex }}>{sp.name}的故事 · 四灵书</div>
              <div className="truncate text-[11px] text-gray-400">全 {chapters.length} 章已开放</div>
            </div>
            <button onClick={onClose} className="btn-ghost rounded-full px-3 py-1.5 text-[13px]">✕</button>
          </div>
        </div>

        {/* 章节 tab */}
        <div className="shrink-0 overflow-x-auto px-4 py-2.5" style={{ borderBottom: `1px solid ${sp.hex}18` }}>
          <div className="flex gap-2">
            {chapters.map((c, i) => {
              const isActive = i === active;
              return (
                <button
                  key={c.index}
                  onClick={() => go(i)}
                  className="relative shrink-0 rounded-lg px-3 py-2 text-[12px] transition"
                  style={{
                    color: isActive ? '#fff' : '#c9d2e6',
                    background: isActive ? `${sp.hex}33` : 'rgba(255,255,255,0.04)',
                    border: `1px solid ${isActive ? sp.hex : `${sp.hex}33`}`,
                    cursor: 'pointer',
                  }}
                >
                  第{c.chapterNo}章 · {c.tier}
                </button>
              );
            })}
          </div>
        </div>

        {/* 正文 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          {chapter && (
            <article className="mx-auto max-w-[560px]">
              <div className="mb-6 text-center">
                <div className="text-[11px] tracking-widest" style={{ color: `${sp.hex}cc` }}>
                  第{chapter.chapterNo}章 · {chapter.tier}
                </div>
                <h2 className="mt-2 text-[20px] font-bold" style={{ color: '#f0f3fb' }}>{chapter.title}</h2>
                <div className="mx-auto mt-3 h-px w-16" style={{ background: `${sp.hex}88` }} />
              </div>
              <div className="flex flex-col gap-4">
                {paragraphs(chapter.body).map((p, i) => (
                  p.isScene ? (
                    <p key={i} className="text-center text-[13px] italic leading-loose" style={{ color: `${sp.hex}bb` }}>
                      {p.text}
                    </p>
                  ) : (
                    <p key={i} className="text-[14px] leading-[2] text-gray-200" style={{ letterSpacing: '0.01em' }}>
                      {p.text}
                    </p>
                  )
                ))}
              </div>
              <div className="mt-10 flex items-center justify-between" style={{ color: '#6b7488' }}>
                <button
                  onClick={() => go(active - 1)}
                  disabled={active <= 0}
                  className="btn-ghost rounded-lg px-3 py-2 text-[12px] disabled:opacity-30"
                >
                  ← 上一章
                </button>
                <span className="text-[11px]">{active + 1} / {chapters.length}</span>
                <button
                  onClick={() => go(active + 1)}
                  disabled={active >= chapters.length - 1}
                  className="btn-ghost rounded-lg px-3 py-2 text-[12px] disabled:opacity-30"
                >
                  下一章 →
                </button>
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
