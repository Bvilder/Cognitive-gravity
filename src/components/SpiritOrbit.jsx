import React, { useState, useRef, useEffect, useCallback } from 'react';
import { SPIRITS, SPIRIT_KEYS } from '../logic/spirits.js';
import { INTRO } from './SpiritIntro.jsx';
import { tierOf } from '../logic/spiritStore.js';

const ABILITY_UNLOCK_BOND = 25;
const ABILITY_LABEL = { Mind: '心情日志', Spirit: '关系星图', Vocation: '目标与习惯', Body: '慢下来' };

const ANGLE_STEP = 90;
const RADIUS_X = 205;
const RADIUS_Z = 74;   // 更扁的轨道 → 更强的俯视
const CAMERA_Z = 330;
const BALL = 128;

// 把 #rrggbb 调亮/调暗，用于发光体表面与边缘光
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// =============================================================
// SpiritOrbit —— 俯视发光体轨道
// 星灵：外层柔光 + 内核光 + 发光边缘，像有生命的微星星体，而不是哑光行星。
// =============================================================
export default function SpiritOrbit({ spirits, onChat, onFocusDomain, initialIndex = 0 }) {
  const [angle, setAngle] = useState(0);
  const active = ((-Math.round(angle / ANGLE_STEP) % 4) + 4) % 4;
  const drag = useRef({ down: false, startX: 0, startAngle: 0, moved: false });
  const viewRef = useRef(null);

  const goTo = useCallback((i) => {
    const idx = ((i % 4) + 4) % 4;
    setAngle((prev) => {
      const cur = prev / ANGLE_STEP;
      let delta = ((-idx - cur) % 4 + 4) % 4;
      if (delta > 2) delta -= 4;
      return (cur + delta) * ANGLE_STEP;
    });
  }, []);

  useEffect(() => {
    onFocusDomain?.(SPIRIT_KEYS[active]);
  }, [active, onFocusDomain]);

  const onPointerDown = (e) => {
    drag.current = { down: true, startX: e.clientX, startAngle: angle, moved: false, pid: e.pointerId };
  };
  const onPointerMove = (e) => {
    if (!drag.current.down) return;
    const dx = e.clientX - drag.current.startX;
    if (!drag.current.moved && Math.abs(dx) > 6) {
      drag.current.moved = true;
      viewRef.current?.setPointerCapture?.(drag.current.pid);
    }
    if (!drag.current.moved) return;
    setAngle(drag.current.startAngle + (dx / 90) * ANGLE_STEP);
  };
  const onPointerUp = () => {
    if (!drag.current.down) return;
    const wasMoved = drag.current.moved;
    drag.current.down = false;
    if (wasMoved) {
      viewRef.current?.releasePointerCapture?.(drag.current.pid);
      setAngle(Math.round(angle / ANGLE_STEP) * ANGLE_STEP);
      drag.current.blockClickUntil = Date.now() + 120;
    }
  };

  function seatOf(i) {
    const theta = ((i * ANGLE_STEP + angle) * Math.PI) / 180;
    const x = Math.sin(theta) * RADIUS_X;
    const z = Math.cos(theta) * RADIUS_Z;
    const depth = (z + RADIUS_Z) / (2 * RADIUS_Z); // 0 正后 ~ 1 正前
    const isFront = depth > 0.93;
    const scale = 0.42 + depth * 0.58;
    const opacity = isFront ? 1 : Math.max(0.4, Math.pow(depth, 1.2) * 0.72);
    // 俯视：靠前的球在画面更低，靠后的更高（整体略上移，给下方信息留空间）
    const y = z * 0.62 - 12;
    return { x, y, z, scale, opacity, zIndex: Math.round(depth * 100), depth, isFront };
  }

  const currentSp = SPIRITS[SPIRIT_KEYS[active]];
  const currentInfo = INTRO[SPIRIT_KEYS[active]];
  const currentBond = spirits?.spirits?.[SPIRIT_KEYS[active]]?.bond || 0;

  return (
    <div className="relative flex h-full w-full flex-col">
      <div className="shrink-0 px-5 pt-3 text-center">
        <div className="text-[10px] font-light tracking-[0.42em] text-white/35">轻触星球 · 左右滑动</div>
      </div>

      {/* 俯视轨道舞台 */}
      <div
        ref={viewRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative min-h-0 flex-1 overflow-hidden"
        style={{ perspective: '1100px', touchAction: 'pan-y', cursor: 'grab' }}
      >
        {SPIRIT_KEYS.map((k, i) => {
          const sp = SPIRITS[k];
          const seat = seatOf(i);
          return (
            <button
              key={k}
              onClick={() => {
                if (Date.now() < (drag.current.blockClickUntil || 0)) return;
                if (seat.isFront) onChat(k);
                else goTo(i);
              }}
              className="absolute left-1/2 top-[43%] block rounded-full"
              style={{
                width: BALL,
                height: BALL,
                transform: `translate3d(calc(-50% + ${seat.x}px), calc(-50% + ${seat.y}px), ${seat.z - CAMERA_Z}px) scale(${seat.scale})`,
                opacity: seat.opacity,
                zIndex: seat.zIndex,
                transition: drag.current.down ? 'none' : 'transform 640ms cubic-bezier(.22,.8,.25,1), opacity 640ms ease',
                pointerEvents: seat.depth < 0.42 && !seat.isFront ? 'none' : 'auto',
              }}
              aria-label={seat.isFront ? `和${sp.name}聊聊` : `让${sp.name}转到眼前`}
            >
              {/* 圣洁外晕：白金色柔光 */}
              <span className="pointer-events-none absolute rounded-full" style={{
                inset: seat.isFront ? -34 : -22,
                background: `radial-gradient(circle, rgba(255,255,255,0.18) 0%, ${sp.hex}30 36%, ${sp.hex}0e 62%, transparent 76%)`,
                filter: 'blur(16px)',
                opacity: seat.isFront ? 1 : 0.55,
              }} />
              {/* 紧贴边缘的辉光 */}
              <span className="pointer-events-none absolute rounded-full" style={{
                inset: -8,
                background: `radial-gradient(circle, ${sp.hex}55 0%, transparent 70%)`,
                filter: 'blur(9px)',
              }} />
              {/* 圣洁行星本体：中心完全不透明，避免背后星点透出来 */}
              <span
                className="relative block h-full w-full overflow-hidden rounded-full"
                style={{
                  background: `radial-gradient(circle at 40% 34%, #ffffff 0%, ${shade(sp.hex, 82)} 9%, ${shade(sp.hex, 48)} 28%, ${sp.hex} 56%, ${shade(sp.hex, -28)} 84%, ${shade(sp.hex, -62)} 100%)`,
                  boxShadow: [
                    'inset 0 0 0 1px rgba(255,255,255,0.42)',
                    `inset 0 0 0 3px ${sp.hex}20`,
                    'inset 8px 9px 20px -8px rgba(255,255,255,0.62)',
                    'inset -16px -18px 34px rgba(2,4,14,0.3)',
                    `0 0 ${seat.isFront ? 42 : 22}px ${sp.hex}66`,
                    `0 0 ${seat.isFront ? 88 : 40}px ${sp.hex}2e`,
                    '0 14px 38px rgba(0,0,0,0.28)',
                  ].join(', '),
                  filter: 'saturate(0.94) brightness(1.04)',
                }}
              >
                {/* 极淡表面纬度纹理 */}
                <span className="absolute inset-0 rounded-full" style={{
                  background: [
                    'radial-gradient(ellipse 46% 18% at 50% 18%, rgba(255,255,255,0.16) 0%, transparent 72%)',
                    'repeating-linear-gradient(118deg, rgba(255,255,255,0.03) 0 1px, transparent 1px 10px)',
                  ].join(', '),
                  opacity: 0.5,
                  mixBlendMode: 'soft-light',
                }} />
                {/* 玻璃薄壳：只要一点反射，不做厚玻璃 */}
                <span className="absolute inset-0 rounded-full" style={{
                  background: 'linear-gradient(132deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.04) 20%, transparent 42%, transparent 68%, rgba(255,255,255,0.1) 100%)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  mixBlendMode: 'screen',
                  opacity: 0.5,
                }} />
              </span>
              <span
                className="pointer-events-none absolute -bottom-7 whitespace-nowrap text-[11px] font-medium tracking-[0.2em]"
                style={{ color: shade(sp.hex, 70), textShadow: `0 0 10px ${sp.hex}66` }}
              >
                {sp.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* 当前星灵的精简信息 */}
      <div className="relative shrink-0 px-6 pb-1 text-center">
        <div
          className="pointer-events-none absolute inset-x-0 -top-6 bottom-[-8px]"
          style={{
            background: 'linear-gradient(180deg, transparent 0%, rgba(7,11,26,0.3) 26%, rgba(7,11,26,0.52) 68%, transparent 100%)',
            filter: 'blur(2px)',
          }}
        />
        <div key={active} className="relative orbit-info">
          <div className="text-[10px] font-light tracking-[0.3em] text-white/55">你的{currentInfo?.room} · {tierOf(currentBond).name}</div>
          <div className="mx-auto mt-1.5 max-w-[340px] text-[13px] font-light italic leading-relaxed text-white/85">“{currentInfo?.quote}”</div>
          <div className="mx-auto mt-3 h-px w-32 overflow-hidden bg-white/10">
            <div className="h-full transition-all duration-500" style={{ width: `${currentBond}%`, background: `${currentSp?.hex}cc` }} />
          </div>
          <div className="mt-4 flex justify-center gap-2.5">
            <button
              onClick={() => onChat(SPIRIT_KEYS[active])}
              className="rounded-full px-6 py-2.5 text-[12px] font-medium tracking-wide transition active:scale-95"
              style={{ color: '#eaf0ff', border: `1px solid ${currentSp?.hex}66`, background: `${currentSp?.hex}14` }}
            >
              和{currentSp?.name}聊聊
            </button>
            <button
              onClick={() => currentBond >= ABILITY_UNLOCK_BOND && onChat(SPIRIT_KEYS[active], true)}
              disabled={currentBond < ABILITY_UNLOCK_BOND}
              className="rounded-full px-4 py-2.5 text-[11px] font-light tracking-wide transition active:scale-95 disabled:cursor-not-allowed"
              style={{ color: 'rgba(255,255,255,0.55)', border: '1px solid rgba(255,255,255,0.12)' }}
            >
              {currentBond >= ABILITY_UNLOCK_BOND ? `✨ ${ABILITY_LABEL[SPIRIT_KEYS[active]]}` : `🔒 ${ABILITY_LABEL[SPIRIT_KEYS[active]]}`}
            </button>
          </div>
        </div>
      </div>

      {/* 极简底部导航 */}
      <div className="shrink-0 px-6 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-[360px] items-center justify-center gap-4">
          <button onClick={() => goTo(active - 1)} className="text-white/30 transition hover:text-white/70" aria-label="上一颗星灵">‹</button>
          <div className="flex flex-1 items-center justify-around">
            {SPIRIT_KEYS.map((k, i) => {
              const sp = SPIRITS[k];
              const on = i === active;
              return (
                <button key={k} onClick={() => goTo(i)} className="flex flex-col items-center gap-1.5" aria-label={`跳转到${sp.title}`}>
                  <span
                    className="rounded-full transition-all duration-500"
                    style={{
                      width: on ? 6 : 4,
                      height: on ? 6 : 4,
                      background: on ? `${sp.hex}` : 'rgba(255,255,255,0.22)',
                      boxShadow: on ? `0 0 8px ${sp.hex}` : 'none',
                    }}
                  />
                  <span className="text-[9px] font-light tracking-widest" style={{ color: on ? `${sp.hex}dd` : 'rgba(255,255,255,0.3)' }}>{sp.name}</span>
                </button>
              );
            })}
          </div>
          <button onClick={() => goTo(active + 1)} className="text-white/30 transition hover:text-white/70" aria-label="下一颗星灵">›</button>
        </div>
      </div>
    </div>
  );
}
