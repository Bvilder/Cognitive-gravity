import React, { useState, useEffect, useRef } from 'react';
import { recordRest, vitalLevel, checkCareToday } from '../logic/bodyCare.js';

// 场景随元气等级进化：L1 暗夜微光 → L2 破晓 → L3 晨光 → L4 晴空暖阳
const SCENE = [
  { level: 1, bg: 'radial-gradient(120% 100% at 50% 30%, rgba(8,12,26,0.98), rgba(2,3,10,0.99))', star: 'rgba(130,160,200,0.5)', ring: 'rgba(90,130,170,0.55)', glow: 'rgba(90,130,170,0.2)', label: '暗夜微光' },
  { level: 2, bg: 'radial-gradient(120% 100% at 50% 30%, rgba(16,30,44,0.97), rgba(4,8,18,0.99))', star: 'rgba(160,220,255,0.7)', ring: 'rgba(85,227,191,0.6)', glow: 'rgba(85,227,191,0.25)', label: '破晓' },
  { level: 3, bg: 'radial-gradient(120% 100% at 50% 30%, rgba(26,46,58,0.96), rgba(8,16,28,0.99))', star: 'rgba(190,240,255,0.8)', ring: 'rgba(167,240,214,0.7)', glow: 'rgba(167,240,214,0.3)', label: '晨光' },
  { level: 4, bg: 'radial-gradient(120% 100% at 50% 30%, rgba(50,62,66,0.95), rgba(20,30,36,0.98))', star: 'rgba(255,236,190,0.9)', ring: 'rgba(255,210,127,0.75)', glow: 'rgba(255,210,127,0.35)', label: '晴空暖阳' },
];

// =============================================================
// RestRitual —— 活力之灵·眠的「靠一会儿」放松仪式
// 呼吸引导（圆环随吸气/呼气放大缩小）+ 治愈场景（缓动的星尘光点）
// 约 30 秒，结束后给一句安抚，并记录一次安眠档案。
// props: onClose, onDone()
// =============================================================
const PHASE_IN = 4;   // 吸气 4 秒
const PHASE_HOLD = 2; // 屏息 2 秒
const PHASE_OUT = 6;  // 呼气 6 秒
const ROUNDS_BY_MIN = { 1: 3, 3: 8, 5: 14 }; // 时长(分钟) → 轮数（每轮 12 秒）

export default function RestRitual({ onClose, onDone, minutes = 3 }) {
  const totalRounds = ROUNDS_BY_MIN[minutes] || 8;
  const [phase, setPhase] = useState('in'); // in | hold | out
  const [round, setRound] = useState(1);
  const [count, setCount] = useState(PHASE_IN);
  const [finished, setFinished] = useState(false);
  const timerRef = useRef(null);
  const [sceneLevel, setSceneLevel] = useState(() => vitalLevel(0).level);
  useEffect(() => {
    // 读取当前元气等级，决定场景
    try {
      const raw = window.localStorage.getItem('cgc.bodycare.v1');
      const o = raw ? JSON.parse(raw) : { vitality: 0 };
      setSceneLevel(vitalLevel(o.vitality || 0).level);
    } catch { setSceneLevel(1); }
  }, []);
  const scene = SCENE[sceneLevel - 1] || SCENE[0];

  useEffect(() => {
    if (finished) return;
    const durations = { in: PHASE_IN, hold: PHASE_HOLD, out: PHASE_OUT };
    setCount(durations[phase]);

    const t = setInterval(() => {
      setCount((c) => {
        if (c > 1) return c - 1;
        // 当前阶段结束，切换
        clearInterval(t);
        if (phase === 'in') setPhase('hold');
        else if (phase === 'hold') setPhase('out');
        else {
          // out 结束
          if (round >= totalRounds) {
            setFinished(true);
            recordRest('breathe');
            checkCareToday();
            onDone?.();
          } else {
            setRound((r) => r + 1);
            setPhase('in');
          }
        }
        return 0;
      });
    }, 1000);

    return () => clearInterval(t);
  }, [phase, round, finished]);

  const phaseLabel = { in: '吸气', hold: '屏住', out: '呼气' }[phase];
  const phaseHint = {
    in: '慢慢吸，让空气把紧绷的地方撑开',
    hold: '停一下，感受这一刻的平静',
    out: '缓缓呼，把累都吐出去',
  }[phase];

  // 呼吸环缩放：吸气放大、呼气缩小
  const scale = phase === 'in' ? 1.0 : phase === 'hold' ? 1.12 : 0.82;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center">
      <div className="absolute inset-0" style={{ background: scene.bg }} />

      {/* 治愈场景：缓动星尘光点（随等级变色） */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 18 }).map((_, i) => {
          const left = (i * 53) % 100;
          const top = (i * 37 + 20) % 100;
          const size = 2 + (i % 3) * 2;
          const delay = (i % 5) * 0.6;
          return (
            <span
              key={i}
              className="absolute rounded-full"
              style={{
                left: `${left}%`,
                top: `${top}%`,
                width: size,
                height: size,
                background: scene.star,
                boxShadow: `0 0 8px ${scene.star}`,
                animation: `arch-sparkle ${3 + (i % 3)}s ease-in-out ${delay}s infinite`,
              }}
            />
          );
        })}
      </div>

      {!finished ? (
        <div className="relative z-10 flex flex-col items-center px-8 text-center">
          <div className="mb-2 text-[13px] text-gray-400">眠陪你，靠一会儿 · {scene.label}</div>
          <div className="mb-1 text-[16px] font-semibold text-gray-100">{phaseLabel}</div>
          <div className="mb-6 text-[12px] text-gray-500">{phaseHint}</div>

          {/* 呼吸环 */}
          <div className="relative mb-8 flex h-56 w-56 items-center justify-center">
            {/* 外圈光晕 */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                transition: 'transform 4s ease-in-out',
                transform: `scale(${scale})`,
                background: `radial-gradient(circle, ${scene.glow}, transparent 70%)`,
                filter: 'blur(2px)',
              }}
            />
            {/* 主环 */}
            <div
              className="absolute inset-6 rounded-full"
              style={{
                transition: 'transform 4s ease-in-out',
                transform: `scale(${scale})`,
                border: `2px solid ${scene.ring}`,
                boxShadow: `0 0 24px ${scene.glow}`,
              }}
            />
            {/* 中心倒计时 */}
            <div className="relative z-10 text-center">
              <div className="text-[52px] font-bold text-gray-100" style={{ color: scene.ring }}>{count}</div>
              <div className="text-[11px] text-gray-500">第 {round}/{totalRounds} 轮</div>
            </div>
          </div>

          <button onClick={() => setFinished(true)} className="text-[12px] text-gray-500 underline">提前结束</button>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col items-center px-8 text-center">
          <div className="mb-3 text-[44px] leading-none">🌙</div>
          <div className="mb-2 text-[18px] font-bold text-gray-100">辛苦了。</div>
          <p className="mb-6 max-w-[260px] text-[13px] leading-relaxed text-gray-400">
            这一会儿，是只属于你的。眠会记得你今天停下来过。
          </p>
          <button
            onClick={onClose}
            className="rounded-full px-8 py-2.5 text-[14px] font-semibold text-gray-100"
            style={{ border: '1px solid rgba(85,227,191,0.5)', background: 'rgba(85,227,191,0.15)' }}
          >
            回到星空
          </button>
        </div>
      )}
    </div>
  );
}
