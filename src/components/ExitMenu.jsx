import React, { useState } from 'react';
import { loadMemory } from '../logic/memory.js';
import { galaxySummary } from '../logic/galaxyStore.js';

// 退出/设置面板：给不同朋友轮流测试用。
// props: onExit() —— 清空数据后回到初识页
export default function ExitMenu({ onExit }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const mem = loadMemory();
  const sum = galaxySummary();

  return (
    <>
      {/* 触发按钮（齿轮） */}
      <button
        onClick={() => setOpen(true)}
        className="rounded-full px-2 py-1 text-[13px] text-gray-300"
        style={{ border: '1px solid rgba(255,255,255,0.15)' }}
        aria-label="设置"
      >
        ⚙
      </button>

      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={() => { setOpen(false); setConfirming(false); }} />
          <div className="glass-deep animate-sheet-up relative w-full max-w-[460px] rounded-t-3xl p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-3xl sm:animate-pop-scale" style={{ position: 'relative' }}>
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

            {/* 当前星空信息 */}
            <div className="mb-4 rounded-2xl px-4 py-3" style={{ border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)' }}>
              <div className="text-[11px] font-semibold tracking-widest text-gray-400">当前这片星空</div>
              <div className="mt-1 text-[14px] text-gray-100">
                {mem.userName ? `「${mem.userName}」的星空` : '尚未命名的星空'}
              </div>
              <div className="mt-0.5 text-[11px] text-gray-500">
                第 {sum.days} 天 · {sum.stars.length} 颗恒星 · {sum.constellations.length} 个星座
              </div>
            </div>

            {!confirming ? (
              <>
                <button
                  onClick={() => setConfirming(true)}
                  className="w-full rounded-2xl py-3 text-[15px] font-bold text-rose-200 transition active:scale-[0.98]"
                  style={{ border: '1px solid rgba(248,113,120,0.45)', background: 'linear-gradient(180deg, rgba(248,113,120,0.16), rgba(248,113,120,0.08))', boxShadow: '0 0 20px rgba(248,113,120,0.18), inset 0 1px 0 rgba(255,255,255,0.08)' }}
                >
                  退出当前星空 · 换个人测试
                </button>
                <p className="mt-2 text-center text-[11px] text-gray-500">
                  会清空这片星空的全部数据，下一个人从初识重新开始。
                </p>
                <button onClick={() => setOpen(false)} className="btn-ghost mt-3 w-full rounded-2xl py-2.5 text-[14px]">
                  继续当前星空
                </button>
              </>
            ) : (
              <>
                <p className="mb-4 text-center text-[14px] leading-relaxed text-gray-200">
                  确定要退出{mem.userName ? `「${mem.userName}」` : '当前'}的星空吗？
                  <br />
                  <span className="text-[12px] text-rose-200/80">这片星空的恒星、星座、记忆都会被清空，无法恢复。</span>
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setConfirming(false)} className="btn-ghost flex-1 rounded-2xl py-3 text-[14px]">
                    再想想
                  </button>
                  <button
                    onClick={() => { onExit?.(); }}
                    className="flex-[1.3] rounded-2xl py-3 text-[14px] font-bold text-rose-100 transition active:scale-[0.98]"
                    style={{ border: '1px solid rgba(248,113,120,0.55)', background: 'linear-gradient(180deg, rgba(248,113,120,0.28), rgba(248,113,120,0.16))', boxShadow: '0 0 26px rgba(248,113,120,0.4), inset 0 1px 0 rgba(255,255,255,0.1)' }}
                  >
                    清空并退出
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
