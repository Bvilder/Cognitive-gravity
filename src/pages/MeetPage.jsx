import React, { useState } from 'react';
import StarbgLite from '../components/StarbgLite.jsx';
import { meet } from '../logic/memory.js';
import { COMPANION } from '../logic/companion.js';
import { SPIRITS } from '../logic/spirits.js';
import { loginWithZhihu, loginEnabled } from '../logic/zhihuAuth.js';

// 四星灵的序章卡片（简短、有人味，点题各自的背景故事）
const ORIGIN_SPIRITS = [
  { key: 'Mind', line: '想清楚却没做的人，后来遇见了栖。她把冷静烧成了火。' },
  { key: 'Body', line: '骂了一整夜也没骂醒的人，后来遇见了眠。她把尖锐磨成了温柔。' },
  { key: 'Spirit', line: '有句话始终没说出口的人，后来遇见了汐。她替所有人听着。' },
  { key: 'Vocation', line: '做成一切却把自己熬干的人，后来遇见了焰。他把火收进了胸腔。' },
];

// 初识页：先讲一段宇宙的来历，再让星灵们向你打招呼。温暖、零压力、可跳过。
export default function MeetPage({ onDone }) {
  const [step, setStep] = useState('origin'); // origin | hello | name
  const [name, setName] = useState('');

  const finish = () => {
    meet({ userName: name.trim(), companionName: COMPANION.defaultName });
    onDone?.();
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <StarbgLite intimacy={step === 'origin' ? 0.25 : 0.1} />
      <div className="relative z-10 mx-auto flex min-h-full max-w-[480px] flex-col items-center justify-center px-6 py-8 text-center">

        {/* 第一屏：宇宙的来历 */}
        {step === 'origin' && (
          <div className="animate-fade-up flex w-full flex-col items-center">
            <div className="mb-5 flex items-center justify-center gap-2">
              {Object.values(SPIRITS).map((sp) => (
                <span key={sp.key} className="h-2 w-2 rounded-full"
                  style={{ background: sp.hex, boxShadow: `0 0 12px ${sp.hex}`, animation: `mini-star-pulse 3s ease-in-out infinite` }} />
              ))}
            </div>
            <div className="text-[10px] tracking-[0.35em] text-gray-600">序章 · 一片星空</div>
            <h1 className="mt-3 text-[21px] font-extrabold leading-snug text-gray-100">
              每个人心里，都有一片星空。
            </h1>
            <p className="mt-4 text-[13px] leading-[1.9] text-gray-400">
              很久以前，那里住着一颗完整的星球。
              <br />
             后来它碎了，裂成四片星域。
              <br />
             从裂缝里，活下来四个星灵——
              <br />
             它们分别记得：<span style={{ color: SPIRITS.Mind.hex }}>想清楚</span>、<span style={{ color: SPIRITS.Body.hex }}>活下去</span>、<span style={{ color: SPIRITS.Spirit.hex }}>被听见</span>、<span style={{ color: SPIRITS.Vocation.hex }}>做成事</span>。
            </p>
            {/* 四星灵序章卡 */}
            <div className="mt-6 flex w-full flex-col gap-2 text-left">
              {ORIGIN_SPIRITS.map((s) => {
                const sp = SPIRITS[s.key];
                return (
                  <div key={s.key} className="flex items-center gap-3 rounded-xl px-3 py-2.5"
                    style={{ background: `${sp.hex}0e`, border: `1px solid ${sp.hex}26` }}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
                      style={{ color: '#0b0e1c', background: `radial-gradient(circle at 40% 35%, #fff, ${sp.hex})`, boxShadow: `0 0 12px ${sp.hex}88` }}>
                      {sp.name}
                    </span>
                    <p className="text-[11px] leading-snug text-gray-400">{s.line}</p>
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => setStep('hello')}
              className="btn-primary mt-7 rounded-2xl px-8 py-3.5 text-[15px] font-bold"
              style={{ color: '#f2f6ff', borderColor: 'rgba(111,180,255,0.55)', background: 'linear-gradient(180deg, rgba(111,180,255,0.28), rgba(111,180,255,0.16))', boxShadow: '0 0 32px rgba(111,180,255,0.3)' }}
            >
              走进这片星空
            </button>
            {loginEnabled() && (
              <button
                onClick={loginWithZhihu}
                className="mt-3 w-full rounded-2xl py-3 text-[13px] font-semibold transition active:scale-[0.98]"
                style={{ color: '#bfd6f5', background: 'rgba(21,100,255,0.14)', border: '1px solid rgba(80,150,255,0.32)' }}
              >
                用知乎账号进入 · 让星球先认识你
              </button>
            )}
            <button onClick={finish} className="mt-3 text-[11px] text-gray-600">跳过</button>
          </div>
        )}

        {/* 第二屏：星灵打招呼 */}
        {step === 'hello' && (
          <div className="animate-fade-up flex flex-col items-center">
            <div
              className="mb-8"
              style={{ width: 96, height: 96, animation: 'float 4s ease-in-out infinite' }}
            >
              <div
                className="h-full w-full rounded-full"
                style={{ background: 'radial-gradient(circle at 40% 35%, #fff, #6fb4ff 52%, rgba(111,180,255,0.3))', boxShadow: '0 0 44px rgba(111,180,255,0.7), 0 0 90px rgba(111,180,255,0.35)' }}
              />
            </div>
            <h1 className="mb-3 text-[24px] font-extrabold leading-snug text-gray-100">
              你好，我是{COMPANION.defaultName}。
            </h1>
            <p className="mb-10 text-[14px] leading-relaxed text-gray-400">
              从今天起，这片星空就是你的了。
              <br />
              想清楚、歇一歇、说说心里的感受、做成一件事——
              <br />
              四个星灵会陪你。无论开心还是难过，都可以来找我们。
            </p>
            <button
              onClick={() => setStep('name')}
              className="btn-primary rounded-2xl px-8 py-3.5 text-[15px] font-bold"
              style={{ color: '#f2f6ff', borderColor: 'rgba(111,180,255,0.55)', background: 'linear-gradient(180deg, rgba(111,180,255,0.28), rgba(111,180,255,0.16))', boxShadow: '0 0 32px rgba(111,180,255,0.3)' }}
            >
              你好呀
            </button>
          </div>
        )}

        {/* 第三屏：问称呼 */}
        {step === 'name' && (
          <div className="animate-fade-up flex w-full flex-col items-center">
            <h2 className="mb-5 text-[20px] font-bold text-gray-100">我该怎么称呼你？</h2>
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 12))}
              onKeyDown={(e) => e.key === 'Enter' && name.trim() && finish()}
              placeholder="一个你喜欢的称呼"
              className="glass mb-6 w-full rounded-2xl px-4 py-3 text-center text-[16px] text-gray-100 placeholder:text-gray-500 focus:outline-none"
              autoFocus
            />
            <div className="flex gap-2">
              <button
                onClick={finish}
                className="btn-ghost rounded-2xl px-6 py-3 text-[14px]"
              >
                先不说
              </button>
              <button
                onClick={finish}
                disabled={!name.trim()}
                className="btn-primary rounded-2xl px-8 py-3 text-[15px] font-bold"
                style={{ color: '#f2f6ff', borderColor: 'rgba(111,180,255,0.55)', background: 'linear-gradient(180deg, rgba(111,180,255,0.28), rgba(111,180,255,0.16))', boxShadow: '0 0 26px rgba(111,180,255,0.3)' }}
              >
                记住我
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
