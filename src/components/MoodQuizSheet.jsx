import React, { useState } from 'react';
import { QUIZ, resolveQuiz, recommendLine } from '../logic/moodQuiz.js';
import { SPIRITS } from '../logic/spirits.js';

// 星灵头像（CSS 渐变球，和主界面一致，不用图片）
function SpiritAvatar({ domain, size = 56 }) {
  const sp = SPIRITS[domain];
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      <span className="orb-ring absolute -inset-1.5 rounded-full" style={{ border: `1px solid ${sp.hex}66` }} />
      <span className="absolute inset-0 flex items-center justify-center rounded-2xl text-[20px] font-bold"
        style={{ color: '#0b0e17', background: `radial-gradient(circle at 38% 32%, #fff, ${sp.hex} 60%, ${sp.hex}aa)`, boxShadow: `0 0 20px ${sp.hex}77` }}>
        {sp.name}
      </span>
    </span>
  );
}

// =============================================================
// 「此刻该找谁」测评：3 个问题 → 推荐星灵 → 一键去聊
// =============================================================
export default function MoodQuizSheet({ onClose, onPick }) {
  const [step, setStep] = useState(0); // 0..2 问题，3 结果
  const [answers, setAnswers] = useState([]);
  const result = step >= QUIZ.length ? resolveQuiz(answers) : null;

  const choose = (idx) => {
    const next = [...answers, idx];
    setAnswers(next);
    setStep(step + 1);
  };
  const back = () => {
    if (step === 0) return;
    setAnswers(answers.slice(0, -1));
    setStep(step - 1);
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-sheet-up relative flex h-[70vh] w-full max-w-[520px] flex-col rounded-t-3xl overflow-hidden"
        style={{ background: 'linear-gradient(180deg, #131a26, #0c0f17)', border: '1px solid rgba(255,255,255,0.08)', borderBottom: 'none' }}>

        {/* 头部 */}
        <div className="flex shrink-0 items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <div className="text-[16px] font-semibold text-gray-100">此刻该找谁</div>
            <div className="text-[11px] text-gray-500 mt-0.5">回答 3 个问题，帮你找到此刻最合适的星灵</div>
          </div>
          <button onClick={onClose} className="btn-ghost h-8 w-8 rounded-lg text-[13px]">✕</button>
        </div>

        {/* 进度条 */}
        <div className="shrink-0 flex gap-1.5 px-5 pt-4">
          {QUIZ.map((_, i) => (
            <span key={i} className="h-1 flex-1 rounded-full transition-colors"
              style={{ background: i < step ? '#6fa5e6' : 'rgba(255,255,255,0.08)' }} />
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
          {step < QUIZ.length ? (
            <div className="flex h-full flex-col">
              <div className="rise-in" key={step}>
                <div className="text-[11px] tracking-widest text-gray-600 mb-2">问题 {step + 1} / {QUIZ.length}</div>
                <h2 className="text-[20px] font-semibold text-gray-100 leading-relaxed">{QUIZ[step].question}</h2>
              </div>
              <div className="mt-8 flex flex-col gap-3">
                {QUIZ[step].options.map((opt, i) => (
                  <button key={i} onClick={() => choose(i)}
                    className="rise-in data-card card-hover flex w-full items-center gap-3 px-4 py-4 text-left"
                    style={{ animationDelay: `${i * 60}ms` }}>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px]"
                      style={{ background: 'rgba(111,165,230,0.12)', color: '#8fb8ef', border: '1px solid rgba(111,165,230,0.3)' }}>
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="text-[14px] text-gray-200">{opt.label}</span>
                    <span className="ml-auto text-[16px] text-gray-600">›</span>
                  </button>
                ))}
              </div>
              {step > 0 && (
                <button onClick={back} className="btn-ghost mt-auto self-start px-4 py-2 text-[12px]">← 上一题</button>
              )}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="text-[11px] tracking-widest text-gray-600 mb-6">为你找到的星灵</div>
              <div className="achievement-celebrate flex flex-col items-center">
                <SpiritAvatar domain={result.domain} size={72} />
                <div className="mt-5 text-[24px] font-semibold" style={{ color: result.spirit.hex }}>
                  {result.spirit.name} · {result.spirit.title}
                </div>
                <div className="mt-1 text-[11px] text-gray-500">{result.spirit.trait}</div>
              </div>
              <div className="mt-6 data-card w-full text-left">
                <p className="text-[13px] leading-relaxed text-gray-200">“{recommendLine(result.domain)}”</p>
              </div>
              <button onClick={() => onPick(result.domain)} className="btn-primary mt-7 w-full py-3 text-[14px] font-semibold">
                去找 {result.spirit.name} 聊聊
              </button>
              <button onClick={() => { setStep(0); setAnswers([]); }} className="mt-4 text-[12px] text-gray-500 underline-offset-4 hover:underline">
                重新测一次
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
