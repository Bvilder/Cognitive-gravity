import React, { useState, useEffect, useRef } from 'react';
import { logPractice } from '../logic/practices.js';
import { primeAudio, playCalm } from '../logic/sound.js';

// =============================================================
// 三个带引导动画的练习：呼吸 / 身体扫描 / 5-4-3-2-1 着陆
// 沉浸式全屏，柔和呼吸动画，完成后有温柔结语。
// =============================================================

// ---------- 通用练习外壳 ----------
function SessionShell({ accent, onClose, onDone, children, duration }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!duration) return;
    const t = setInterval(() => setProgress((p) => Math.min(100, p + 100 / (duration * 10))), 100);
    return () => clearInterval(t);
  }, [duration]);
  useEffect(() => { if (progress >= 100 && duration) onDone?.(); }, [progress, duration, onDone]);
  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center"
      style={{ background: 'radial-gradient(circle at 50% 45%, #131a24, #080b12 70%)' }}>
      <button onClick={onClose} className="btn-ghost absolute right-5 top-5 h-9 w-9 rounded-full text-[14px]">✕</button>
      <div className="flex flex-col items-center px-8 text-center">{children}</div>
      {duration > 0 && (
        <div className="absolute bottom-10 left-10 right-10">
          <div className="progress-track h-1"><div className="progress-fill" style={{ width: `${progress}%`, background: accent }} /></div>
        </div>
      )}
    </div>
  );
}

// ---------- 练习 1：呼吸 ----------
const PHASES = [
  { label: '吸气', sec: 4, scale: 1 },
  { label: '屏息', sec: 2, scale: 1 },
  { label: '呼气', sec: 6, scale: 0.72 },
];
const ROUNDS = { 1: 3, 3: 8, 5: 14 };

export function BreathSession({ minutes, onClose, onDone }) {
  const total = ROUNDS[minutes] || 8;
  const [round, setRound] = useState(0);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [countdown, setCountdown] = useState(PHASES[0].sec);
  const [phase, setPhase] = useState(PHASES[0]);
  const [finished, setFinished] = useState(false);

  // 唤醒音频上下文，并在每次阶段切换时给一个舒缓的吸气/呼气提示音
  useEffect(() => { primeAudio(); }, []);
  useEffect(() => {
    if (finished) return;
    if (phase.label === '吸气') playCalm('inhale');
    else if (phase.label === '呼气') playCalm('exhale');
  }, [phaseIdx, finished]);

  useEffect(() => {
    if (finished) return;
    const timer = setInterval(() => {
      setCountdown((c) => {
        if (c > 1) return c - 1;
        // 进入下一阶段
        const nextPhase = (phaseIdx + 1) % PHASES.length;
        if (nextPhase === 0) {
          const nextRound = round + 1;
          if (nextRound >= total) {
            clearInterval(timer);
            setFinished(true);
            logPractice('breathe', minutes);
            setTimeout(() => onDone?.(), 2000);
            return 0;
          }
          setRound(nextRound);
        }
        setPhaseIdx(nextPhase);
        setPhase(PHASES[nextPhase]);
        return PHASES[nextPhase].sec;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [phaseIdx, round, total, finished, minutes, onDone]);

  if (finished) {
    return (
      <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center" style={{ background: 'radial-gradient(circle at 50% 45%, #12241e, #080b12 70%)' }}>
        <div className="text-[42px] mb-4" style={{ color: '#5ac8aa' }}>✓</div>
        <div className="text-[18px] text-gray-100 font-medium">做完了。</div>
        <p className="mt-2 text-[13px] text-gray-400">你刚刚，好好陪了自己 {minutes} 分钟。</p>
        <p className="mt-6 text-[12px] text-gray-600">片刻后自动返回</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center" style={{ background: 'radial-gradient(circle at 50% 45%, #101c19, #080b12 70%)' }}>
      <button onClick={onClose} className="btn-ghost absolute right-5 top-5 h-9 w-9 rounded-full text-[14px]">✕</button>
      <div className="text-[11px] tracking-[0.3em] mb-8" style={{ color: '#5ac8aa88' }}>呼 吸</div>
      {/* 呼吸光球：吸气放大，呼气缩小 */}
      <div className="relative flex items-center justify-center" style={{ width: 220, height: 220 }}>
        <div className="absolute inset-0 rounded-full" style={{ background: 'radial-gradient(circle, rgba(90,200,170,0.25), transparent 70%)' }} />
        <div className="breathe-orb rounded-full"
          style={{
            width: 140, height: 140,
            background: 'radial-gradient(circle at 40% 35%, #a8e6d4, #3a9c81)',
            boxShadow: '0 0 60px rgba(90,200,170,0.5)',
            transform: `scale(${phase.scale})`,
            transition: `transform ${phase.sec}s ease-in-out`,
          }} />
      </div>
      <div className="mt-8 text-[22px] font-light text-gray-100">{phase.label}</div>
      <div className="mt-2 text-[13px] text-gray-500 tabular-nums">{countdown}</div>
      <div className="mt-8 text-[11px] text-gray-600">第 {round + 1} / {total} 轮</div>
      <p className="absolute bottom-12 text-[12px] text-gray-600">跟着光球的节奏，慢慢来</p>
    </div>
  );
}

// ---------- 练习 2：渐进式肌肉放松（绷紧 → 松开，真实有效的 PMR） ----------
const RELAX_STEPS = [
  { name: '双手', hint: '用力握拳，感受紧绷，然后松开' },
  { name: '肩膀', hint: '把肩膀用力耸起，然后放下' },
  { name: '面部', hint: '紧闭眼睛和嘴巴，然后舒展' },
  { name: '腹部', hint: '收紧腹部，然后放松' },
  { name: '双腿', hint: '绷直双腿，然后完全松开' },
];

export function RelaxSession({ onClose, onDone }) {
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState('tense'); // tense(绷紧) → release(松开)
  const [finished, setFinished] = useState(false);
  const cur = RELAX_STEPS[step];

  // 每次「松开」时给一记温润的钟声，呼应身体放下力气的瞬间
  useEffect(() => { primeAudio(); }, []);
  useEffect(() => {
    if (finished) return;
    if (phase === 'release') playCalm('relax');
  }, [phase, step, finished]);

  useEffect(() => {
    if (finished) return;
    // 绷紧 4 秒 → 松开 6 秒 → 下一步
    const delay = phase === 'tense' ? 4000 : 6000;
    const t = setTimeout(() => {
      if (phase === 'tense') setPhase('release');
      else if (step < RELAX_STEPS.length - 1) { setStep(step + 1); setPhase('tense'); }
      else {
        setFinished(true);
        logPractice('relax', 1);
        setTimeout(() => onDone?.(), 2200);
      }
    }, delay);
    return () => clearTimeout(t);
  }, [step, phase, finished, onDone]);

  if (finished) {
    return (
      <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center" style={{ background: 'radial-gradient(circle at 50% 45%, #101d26, #080b12 70%)' }}>
        <div className="text-[42px] mb-4" style={{ color: '#7fb8e0' }}>✓</div>
        <div className="text-[18px] text-gray-100 font-medium">整个人，松下来了。</div>
        <p className="mt-2 text-[13px] text-gray-400">紧绷和放松的对比，身体记得住。</p>
      </div>
    );
  }

  const tensing = phase === 'tense';
  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center" style={{ background: 'radial-gradient(circle at 50% 45%, #0e1820, #080b12 70%)' }}>
      <button onClick={onClose} className="btn-ghost absolute right-5 top-5 h-9 w-9 rounded-full text-[14px]">✕</button>
      <div className="text-[11px] tracking-[0.3em] mb-8" style={{ color: '#7fb8e088' }}>渐 进 放 松</div>
      {/* 收缩/舒展的光球：绷紧时收缩变亮，松开时扩散变柔 */}
      <div className="relative flex items-center justify-center" style={{ width: 200, height: 200 }}>
        <div className="absolute inset-0 rounded-full" style={{ background: 'radial-gradient(circle, rgba(127,184,224,0.2), transparent 70%)' }} />
        <div className="relax-orb rounded-full"
          style={{
            width: 130, height: 130,
            background: tensing
              ? 'radial-gradient(circle at 42% 38%, #b8dcf5, #4a8fc4)'
              : 'radial-gradient(circle at 42% 38%, #8fc8e8, #2e6b92)',
            boxShadow: tensing ? '0 0 30px rgba(127,184,224,0.55)' : '0 0 60px rgba(127,184,224,0.3)',
            transform: tensing ? 'scale(0.82)' : 'scale(1.08)',
            transition: 'transform 3.5s cubic-bezier(0.22,1,0.36,1), background 1s ease, box-shadow 1s ease',
          }} />
      </div>
      <div className="mt-8 text-[22px] font-light text-gray-100">{tensing ? '绷紧' : '松开'}</div>
      <p className="mt-2 text-[13px] text-gray-400">{cur.name} · {tensing ? cur.hint.split('，然后')[0] : '让力气流走，感受松开的感觉'}</p>
      <div className="mt-8 flex gap-1.5">
        {RELAX_STEPS.map((_, i) => <span key={i} className="h-1 w-6 rounded-full" style={{ background: i <= step ? '#7fb8e0' : 'rgba(255,255,255,0.1)' }} />)}
      </div>
      <p className="absolute bottom-12 text-[12px] text-gray-600">{tensing ? '用力，保持几秒' : '慢慢松开，别急'}</p>
    </div>
  );
}

// ---------- 练习 3：思绪清空（写下盘旋的事，看着它飘远） ----------
export function UnloadSession({ onClose, onDone }) {
  const [thought, setThought] = useState('');
  const [released, setReleased] = useState([]); // 已放飞的文字
  const [flying, setFlying] = useState(null);   // 正在飞走的文字

  useEffect(() => { primeAudio(); }, []);

  const release = () => {
    if (!thought.trim()) return;
    playCalm('unload'); // 思绪随上扬的轻音飘远
    setFlying(thought);
    setThought('');
    setTimeout(() => {
      setReleased((r) => [...r, flying]);
      setFlying(null);
      logPractice('unload', 1);
    }, 1400);
  };

  const finish = () => {
    logPractice('unload', 1);
    setTimeout(() => onDone?.(), 200);
  };

  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center px-6" style={{ background: 'radial-gradient(circle at 50% 45%, #171025, #080b12 70%)' }}>
      <button onClick={onClose} className="btn-ghost absolute right-5 top-5 h-9 w-9 rounded-full text-[14px]">✕</button>
      <div className="text-[11px] tracking-[0.3em] mb-3" style={{ color: '#c8a0e088' }}>思 绪 清 空</div>
      <p className="mb-8 text-[13px] text-gray-500">把脑子里盘旋的事写下来，看着它飘远。</p>

      {/* 放飞区域：文字变成光点飘走 */}
      <div className="relative mb-6 flex h-28 w-full max-w-sm items-center justify-center overflow-hidden rounded-2xl"
        style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(200,160,224,0.15)' }}>
        {flying && (
          <div key={flying} className="thought-fly absolute text-[14px]" style={{ color: '#c8a0e0' }}>{flying}</div>
        )}
        {!flying && released.length === 0 && (
          <span className="text-[12px] text-gray-700">写下的思绪，会在这里飘散</span>
        )}
        {!flying && released.length > 0 && (
          <span className="text-[12px] text-gray-600">已经放走了 {released.length} 件心事</span>
        )}
      </div>

      <div className="flex w-full max-w-sm gap-2">
        <input
          value={thought}
          onChange={(e) => setThought(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && release()}
          placeholder="比如：那封一直没回的消息…"
          autoFocus
          className="min-w-0 flex-1 rounded-lg px-3 py-2.5 text-[13px] text-gray-100 placeholder:text-gray-600 focus:outline-none"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(200,160,224,0.25)' }}
        />
        <button onClick={release} disabled={!thought.trim()} className="btn-primary px-4 py-2.5 text-[12px]" style={{ background: '#c8a0e0', color: '#0b0e17' }}>放飞</button>
      </div>

      <div className="mt-6 flex flex-col items-center gap-2">
        <button onClick={finish} className="text-[12px] text-gray-500 underline-offset-4 hover:underline">做完了</button>
        <p className="text-[11px] text-gray-700">写下来，就是把它从脑子里卸下来</p>
      </div>
    </div>
  );
}
