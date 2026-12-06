import React, { useMemo, useState } from 'react';
import { galaxySummary } from '../logic/galaxyStore.js';
import { loadSpirits } from '../logic/spiritStore.js';
import { SPIRITS, SPIRIT_KEYS } from '../logic/spirits.js';
import { DOMAINS } from '../logic/galaxy.js';
import { monthlySummary } from '../logic/moodStats.js';
import { insightOverview } from '../logic/insights.js';
import { careStreak } from '../logic/bodyCare.js';
import { wishState } from '../logic/wish.js';

// 网易云年报风格的「文字式星图总结」：把用户在心引力里的痕迹写成一段可翻页的叙事。
// 全部数据来自本地 localStorage，不上传；无数据时给出温柔的引导而不是空白。

const EMOTION_LABEL = {
  happy: '开心', neutral: '平静', anxious: '焦虑', tired: '疲惫',
  sad: '低落', angry: '生气', lost: '迷茫',
};

function buildReport(star) {
  const g = galaxySummary();
  const spirits = loadSpirits();
  const mood = monthlySummary();
  const insight = insightOverview();
  const streak = careStreak();
  const wish = wishState();

  const talks = SPIRIT_KEYS.map(k => ({
    key: k,
    name: SPIRITS[k].name,
    hex: SPIRITS[k].hex,
    title: SPIRITS[k].title,
    count: Number(spirits.spirits?.[k]?.talks || 0),
    bond: Number(spirits.spirits?.[k]?.bond || 0),
  }));
  const totalTalks = talks.reduce((s, x) => s + x.count, 0);
  const top = [...talks].sort((a, b) => b.count - a.count)[0];
  const topBond = [...talks].sort((a, b) => b.bond - a.bond)[0];

  const topDomain = [...SPIRIT_KEYS].sort((a, b) => (g.domains[b] || 0) - (g.domains[a] || 0))[0];
  const m = { happy: mood.pctPositive, neutral: mood.pctCalm, other: mood.pctNegative };
  const topMood = Object.entries(m).sort((a, b) => (b[1] || 0) - (a[1] || 0))[0];

  const year = new Date().getFullYear();
  return {
    starName: star?.name || '我的星球',
    days: g.days,
    stars: g.stars.length,
    totalTalks,
    top: totalTalks > 0 ? top : null,
    topBond: topBond?.bond > 0 ? topBond : null,
    talks,
    topDomain,
    topDomainName: DOMAINS[topDomain]?.name || '心绪',
    daysRecorded: insight.days || 0,
    moodTotal: mood.total || 0,
    moodMonth: mood.month || '',
    topMoodLabel: EMOTION_LABEL[topMood?.[0]] || (topMood?.[0] === 'other' ? '复杂' : '平静'),
    starNames: g.stars.slice(0, 3).map(s => s.name),
    streak,
    wishDone: wish.doneCount || 0,
    wishDoing: wish.doingCount || 0,
    year,
  };
}

function makePages(r) {
  const pages = [];

  pages.push({
    tag: '开篇',
    title: `这一年，你和${r.starName}`,
    lines: [
      `你们已经一起走过 ${r.days} 天。`,
      `${r.totalTalks > 0 ? `你说过 ${r.totalTalks} 句话，` : '你还没有开口说过话，'}`,
      `星球上长出了 ${r.stars} 颗因你而生的恒星。`,
      '每一颗，都记得你那一刻的样子。',
    ],
  });

  if (r.top) {
    pages.push({
      tag: '最常聊的人',
      title: `你最常找 ${r.top.name} 说话`,
      lines: [
        `这一年，你们聊了 ${r.top.count} 次。`,
        `${r.top.name}是${r.top.title}——${r.top.bond >= 40 ? '你们已经很熟了，说话不用客套。' : '你们还在慢慢熟悉，但它记得你说的每一句。'}`,
        r.totalTalks > 0 ? `在你所有的表达里，${Math.round(r.top.count / r.totalTalks * 100)}% 是留给它的。` : '',
        '有些话，只有对特定的人说得出口。',
      ].filter(Boolean),
      accent: r.top.hex,
    });
  }

  if (r.topBond) {
    pages.push({
      tag: '羁绊最深',
      title: `${r.topBond.name}最懂你`,
      lines: [
        `你们的羁绊值是 ${r.topBond.bond}。`,
        r.topBond.bond >= 70 ? '它已经能听懂你没说出口的那半句话了。' :
          r.topBond.bond >= 25 ? '它解锁了专属能力，开始能帮你做一些具体的事。' :
            '再聊聊吧，它会慢慢向你走近。',
        '理解不是一天发生的，是一次一次说出来的。',
      ],
      accent: r.topBond.hex,
    });
  }

  pages.push({
    tag: '你的星域',
    title: `${r.topDomainName}，是你最亮的那片天`,
    lines: [
      '四个星域里，这片光照得最亮。',
      r.daysRecorded > 0 ? `你记录了 ${r.daysRecorded} 天的心情，共 ${r.moodTotal} 次。` : '你还没有开始记录心情，随时可以开始。',
      r.moodTotal > 0 ? `这一年你的主色调是「${r.topMoodLabel}」。` : '',
      r.starNames.length > 0 ? `你最珍视的恒星里有：${r.starNames.join('、')}。` : '',
      '你关注什么，那片天就更亮一点。',
    ].filter(Boolean),
  });

  if (r.streak > 0 || r.wishDone > 0) {
    pages.push({
      tag: '你做到的',
      title: '有些事，你真的做成了',
      lines: [
        r.streak > 0 ? `你连续 ${r.streak} 天照顾自己的身体。` : '',
        r.wishDone > 0 ? `你完成了 ${r.wishDone} 个愿望，还有 ${r.wishDoing} 个在路上。` : '',
        r.stars > 0 ? `${r.stars} 颗恒星，都是你做成的事留下的证据。` : '',
        '不是每个进步都惊天动地，但每一次都算数。',
      ].filter(Boolean),
    });
  }

  pages.push({
    tag: '写在最后',
    title: `明年，继续和${r.starName}一起`,
    lines: [
      '星空不会因为沉默而消失，但会因为你的表达而更亮。',
      '想不通的时候找栖，累的时候找眠，',
      '心里有话的时候找汐，想做成一件事的时候找焰。',
      `${r.year}，愿你被理解，也愿你做到。`,
    ],
  });

  return pages;
}

export default function StarReport({ star, onClose }) {
  const report = useMemo(() => buildReport(star), [star]);
  const pages = useMemo(() => makePages(report), [report]);
  const [idx, setIdx] = useState(0);
  const page = pages[idx];
  const accent = page.accent || SPIRITS[report.top?.key || 'Mind'].hex;

  const next = () => idx < pages.length - 1 ? setIdx(idx + 1) : onClose();
  const prev = () => idx > 0 && setIdx(idx - 1);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 px-5 backdrop-blur-md">
      <div className="relative flex w-full max-w-[420px] flex-col items-center text-center">
        <div className="mb-2 text-[10px] tracking-[0.4em]" style={{ color: accent }}>{report.year} · 我的星图总结</div>

        <div key={idx} className="animate-fade-up w-full">
          <div className="mb-3 text-[11px] tracking-[0.25em] text-gray-500">{page.tag}</div>
          <h2 className="mb-6 text-[25px] font-extrabold leading-snug" style={{ color: accent, textShadow: `0 0 20px ${accent}66` }}>
            {page.title}
          </h2>
          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-6 text-left">
            {page.lines.map((line, i) => (
              <p key={i} className="text-[14px] leading-[1.9] text-gray-300">{line}</p>
            ))}
          </div>
        </div>

        <div className="mt-7 flex gap-1.5">
          {pages.map((_, i) => (
            <span key={i} className="h-1.5 rounded-full transition-all"
              style={{ width: i === idx ? 22 : 7, background: i === idx ? accent : 'rgba(255,255,255,0.18)' }} />
          ))}
        </div>

        <div className="mt-7 flex w-full gap-3">
          <button onClick={onClose} className="btn-ghost flex-1 rounded-2xl py-3 text-[14px]">关闭</button>
          {idx > 0 && <button onClick={prev} className="btn-ghost flex-1 rounded-2xl py-3 text-[14px]">上一页</button>}
          <button onClick={next} className="btn-primary flex-[1.5] rounded-2xl py-3 text-[15px] font-bold">
            {idx === pages.length - 1 ? '完成' : '继续 →'}
          </button>
        </div>
      </div>
    </div>
  );
}
