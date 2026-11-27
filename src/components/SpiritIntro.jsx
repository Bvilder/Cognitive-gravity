import React, { useState } from 'react';
import { SPIRITS, SPIRIT_KEYS } from '../logic/spirits.js';
import { starColorById } from '../logic/star.js';

// 四星灵的「房间」介绍（首次进入星系的引导）。
// 每个星灵性格迥异：热血(栖) / 温和清醒(眠) / 共情(汐) / 嘴硬务实(焰)。
export const INTRO = {
  Mind: {
    room: '书房',
    tags: ['热血', '行动派', '点火就着'],
    quote: '别想「能不能」，先想「要不要」，剩下的我陪你冲。',
    desc: '它眼里总烧着一团火，最见不得你原地打转。它会激你，也会第一个为你骄傲，推着你把「想」变成「做」，把心里那点热望，硬是烧成现实。',
    fit: '想做成一件事、需要有人推你一把的时候，找它。'
  },
  Body: {
    room: '卧室',
    tags: ['温和', '清醒', '慢慢捋平'],
    quote: '别急，坐下来，我们把事情慢慢说清楚。',
    desc: '它像午后的树荫，不催你、不凶你。你心里那团乱麻，它不急着替你剪断，而是一根一根，陪你慢慢捋直。它说话轻，可每句都清醒得让人安心。',
    fit: '心乱、想不清、需要有人陪你把事捋一捋的时候，找它。'
  },
  Spirit: {
    room: '客厅',
    tags: ['敏感', '黏人', '沉浸式共情'],
    quote: '不用整理好再来，原样丢给我。我哪也不去。',
    desc: '它和眠正相反——不催你、不劝你，就陪你泡在情绪里。你的委屈像团湿棉花，它会帮你捧着、说给你听。它话多、黏人，感性到有点不接地气。',
    fit: '难过、委屈、想有人陪着一起感受的时候，找它。'
  },
  Vocation: {
    room: '工坊',
    tags: ['嘴硬心软', '务实', '关心身体'],
    quote: '哭完了就去喝水。我说真的。',
    desc: '它嘴上不饶人，开口就是「几点睡的」「吃饭没」。可你仔细听，每句凶巴巴的话底下，都是怕你把自己熬坏。它不陪你沉浸在情绪里，它把你拽回身体。',
    fit: '熬太晚、忘了吃饭、绷到快断的时候，找它——虽然它会先骂你两句。'
  },
};

// 最后一个引导页：介绍「我的星球」，并邀请玩家给它起名
const MY_STAR = {
  label: '这是你的',
  title: '我的星球',
  desc: '它在这片星空里，只属于你。你每照顾自己一次，它就亮一点；你说出的每一件做成的事，都会在它身边长成一颗恒星。它会从一点微光，慢慢长成一颗完整的星。',
  prompt: '给它起个名字吧，以后它就带着这个名字，陪你很久很久。',
};

export default function SpiritIntro({ star, onDone }) {
  const [idx, setIdx] = useState(0);
  const [name, setName] = useState(star?.name || '');
  const isMyStar = idx >= SPIRIT_KEYS.length;
  const sp = isMyStar ? null : SPIRITS[SPIRIT_KEYS[idx]];
  const info = isMyStar ? null : INTRO[SPIRIT_KEYS[idx]];
  const starColor = starColorById(star?.colorId);
  const accentHex = isMyStar ? starColor.hex : sp.hex;

  const next = () => {
    if (idx < SPIRIT_KEYS.length) setIdx(idx + 1);
    else onDone(name);
  };
  const skip = () => onDone('');

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-md">
      <div className="flex w-full max-w-[420px] flex-col items-center px-6 text-center">
        {isMyStar ? (
          // —— 我的星球：介绍 + 起名 ——
          <>
            <div key="orb-star" className="animate-fade-up mb-7">
              <div
                className="flex h-24 w-24 items-center justify-center rounded-full px-2 text-[20px] font-bold leading-tight"
                style={{
                  color: '#0b0e1c',
                  background: `radial-gradient(circle at 40% 35%, #fff, ${starColor.hex})`,
                  boxShadow: `0 0 30px ${starColor.hex}cc, 0 0 80px ${starColor.hex}55`,
                  animation: 'float 4s ease-in-out infinite',
                }}
              >
                {name.trim() || '我的星球'}
              </div>
            </div>

            <div key="txt-star" className="animate-fade-up">
              <div className="mb-1 text-[11px] tracking-[0.35em] text-gray-400">{MY_STAR.label}</div>
              <h2 className="mb-3 text-[26px] font-extrabold" style={{ color: starColor.hex, textShadow: `0 0 18px ${starColor.hex}66` }}>
                {MY_STAR.title}
              </h2>
              <p className="mb-4 text-[14px] leading-relaxed text-gray-300">{MY_STAR.desc}</p>
              <p className="mb-4 text-[12px] leading-relaxed text-gray-500">{MY_STAR.prompt}</p>
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 12))}
                onKeyDown={(e) => { if (e.key === 'Enter') next(); }}
                placeholder="给它起个名字…"
                autoFocus
                className="w-full rounded-2xl bg-black/30 px-4 py-3 text-center text-[16px] text-gray-100 placeholder:text-gray-500 focus:outline-none"
                style={{ border: `1px solid ${starColor.hex}44` }}
              />
            </div>
          </>
        ) : (
          // —— 四个星灵 ——
          <>
            <div key={`orb-${SPIRIT_KEYS[idx]}`} className="animate-fade-up mb-7">
              <div
                className="flex h-24 w-24 items-center justify-center rounded-full text-[32px] font-bold"
                style={{
                  color: '#0b0e1c',
                  background: `radial-gradient(circle at 40% 35%, #fff, ${sp.hex})`,
                  boxShadow: `0 0 30px ${sp.hex}cc, 0 0 80px ${sp.hex}55`,
                  animation: 'float 4s ease-in-out infinite',
                }}
              >
                {sp.name}
              </div>
            </div>

            <div key={`txt-${SPIRIT_KEYS[idx]}`} className="animate-fade-up">
              <div className="mb-1 text-[11px] tracking-[0.35em] text-gray-400">你的{info.room}</div>
              <h2 className="mb-2 text-[26px] font-extrabold" style={{ color: sp.hex, textShadow: `0 0 18px ${sp.hex}66` }}>
                {sp.title}
              </h2>

              <div className="mb-4 flex justify-center gap-2">
                {info.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full px-2.5 py-1 text-[11px]"
                    style={{ color: sp.hex, border: `1px solid ${sp.hex}55`, background: `${sp.hex}14` }}
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <p className="mb-3 text-[15px] italic leading-relaxed" style={{ color: sp.hex, textShadow: `0 0 12px ${sp.hex}44` }}>
                “{info.quote}”
              </p>

              <p className="mb-3 text-[14px] leading-relaxed text-gray-300">{info.desc}</p>

              <p className="text-[12px] leading-relaxed text-gray-500">{info.fit}</p>
            </div>
          </>
        )}

        {/* 进度点：4 星灵 + 1 我的星球 */}
        <div className="mt-9 flex gap-2">
          {SPIRIT_KEYS.map((k, i) => (
            <span
              key={k}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{ width: i === idx ? 24 : 8, background: i === idx ? SPIRITS[k].hex : 'rgba(255,255,255,0.18)' }}
            />
          ))}
          <span
            className="h-1.5 rounded-full transition-all duration-300"
            style={{ width: isMyStar ? 24 : 8, background: isMyStar ? starColor.hex : 'rgba(255,255,255,0.18)' }}
          />
        </div>

        {/* 按钮 */}
        <div className="mt-9 flex w-full gap-3">
          <button onClick={skip} className="btn-ghost flex-1 rounded-2xl py-3 text-[14px]">
            跳过
          </button>
          <button
            onClick={next}
            className="btn-primary flex-[1.5] rounded-2xl py-3 text-[15px] font-bold"
            style={{ color: '#f2f6ff', borderColor: `${accentHex}66`, background: `linear-gradient(180deg, ${accentHex}2a, ${accentHex}14)`, boxShadow: `0 0 20px ${accentHex}3a` }}
          >
            {isMyStar ? '完成' : '下一位'}
          </button>
        </div>
      </div>
    </div>
  );
}
