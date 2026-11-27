import React, { useState } from 'react';
import { SPIRITS } from '../logic/spirits.js';
import { EMOTION_DOMAIN } from '../logic/galaxy.js';
import { galaxySummary, logMood, imprint } from '../logic/galaxyStore.js';
import {
  trendData, monthlySummary, addSceneTag, allSceneTags,
} from '../logic/moodStats.js';
import {
  BODY_PARTS, PART_LEVELS, logBodyPart, logSleep, checkCareToday, caredToday,
  careStreak, careDayList, bodyPartStats, sleepRecords,
} from '../logic/bodyCare.js';
import {
  wishState, makeWish, addStep, toggleStep, removeStep, goalProgress,
  todayActions, reviewWish, setWishDue, completeWish,
} from '../logic/wish.js';
import {
  relationshipState, setPerson, addMoment, removeMoment, relationshipInsight, MOMENT_MOODS,
} from '../logic/relationship.js';
import {
  PRACTICES, practiceCount, practiceMinutes, lastPractice,
} from '../logic/practices.js';
import { BreathSession, RelaxSession, UnloadSession } from './PracticeSessions.jsx';
import { syncAchievements, claimAchievement, achievementList } from '../logic/achievements.js';
import StarDetail from './StarDetail.jsx';

// 星灵头像：CSS 渐变光球 + 轨道环（前版风格，不用生成图）
function SpiritAvatar({ domain, size = 48 }) {
  const sp = SPIRITS[domain] || SPIRITS.Mind;
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      <span className="orb-ring absolute -inset-1 rounded-full" style={{ border: `1px solid ${sp.hex}55` }} />
      <span
        className="absolute inset-0 flex items-center justify-center rounded-2xl text-[16px] font-bold"
        style={{
          color: '#0b0e17',
          background: `radial-gradient(circle at 38% 32%, #fff, ${sp.hex} 60%, ${sp.hex}aa)`,
          boxShadow: `0 0 16px ${sp.hex}66`,
        }}
      >
        {sp.name}
      </span>
    </span>
  );
}
// =============================================================
// 可视化组件：让用户一眼看懂"这个功能能干嘛、怎么用"
// =============================================================

// 每个功能的引导信息：一句话说明 + 三步流程 + 为什么值得做
const FEATURE_META = {
  Mind: {
    icon: '◌', name: '心情天气', oneLine: '把说不清的心情，变成看得见的天气',
    steps: ['选一个此刻的心情', '调强度、加场景', '记下 · 它会变成往前的一步'],
    why: '被命名的情绪会失去重量。你每记一笔，星域就亮一点。',
  },
  Spirit: {
    icon: '◈', name: '关系星图', oneLine: '把一个重要的人，慢慢拼成一张星图',
    steps: ['写下 TA 是谁', '记下共同时刻', '看你们之间长出的星'],
    why: '情绪会骗人，但一起走过的时刻不会。每一笔，都是一颗星。',
  },
  Vocation: {
    icon: '◆', name: '目标与习惯', oneLine: '把想做的事，拆成今晚就能迈的一步',
    steps: ['写下一个目标', '拆成具体小步骤', '完成它 · 长成一颗恒星'],
    why: '做成一件事会永久点亮你的星空。别贪大，先做一步。',
  },
  Body: {
    icon: '☾', name: '慢下来', oneLine: '替你的身体，说出那句"可以歇了"',
    steps: ['选一个练习跟着做', '或记下身体的信号', '好好睡一觉'],
    why: '人不是被骂醒的，是被接住之后，自己慢慢松下来的。',
  },
};

// 功能引导 Hero：图标 + 一句话 + 三步流程 + 为什么
function FeatureHero({ domain, sp, persona }) {
  const m = FEATURE_META[domain];
  return (
    <div className="rise-in feature-hero" style={{ borderColor: `${sp.hex}44`, background: `linear-gradient(135deg, ${sp.hex}12, ${sp.hex}04)` }}>
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[26px]"
          style={{ background: `radial-gradient(circle at 40% 35%, ${sp.hex}44, ${sp.hex}12)`, color: sp.hex, border: `1px solid ${sp.hex}55`, boxShadow: `0 0 20px ${sp.hex}33` }}>
          {m.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold" style={{ color: sp.hex }}>{m.name}</div>
          <div className="mt-0.5 text-[12px] leading-snug text-gray-200">{m.oneLine}</div>
        </div>
      </div>
      {/* 三步流程：带序号和连线 */}
      <div className="mt-4 flex items-center">
        {m.steps.map((s, i) => (
          <React.Fragment key={i}>
            {i > 0 && <span className="h-px flex-1" style={{ background: `${sp.hex}55` }} />}
            <div className="flex shrink-0 flex-col items-center text-center" style={{ width: 76 }}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold"
                style={{ background: `${sp.hex}26`, color: sp.hex, border: `1px solid ${sp.hex}66` }}>{i + 1}</span>
              <span className="mt-1.5 text-[10px] leading-tight text-gray-400">{s}</span>
            </div>
          </React.Fragment>
        ))}
      </div>
      {/* 星灵的一句话 + 为什么值得做 */}
      <div className="mt-4 rounded-xl px-3 py-2.5" style={{ background: 'rgba(255,255,255,0.035)', border: `1px solid ${sp.hex}22` }}>
        <p className="text-[11px] italic leading-relaxed" style={{ color: sp.hex }}>“{persona.quote}”</p>
        <p className="mt-1.5 text-[10px] leading-relaxed text-gray-500">{m.why}</p>
      </div>
    </div>
  );
}

// 进度环（SVG）——用于目标完成度
function ProgressRing({ pct, hex, size = 64, label }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(100, Math.max(0, pct)) / 100);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={hex} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={off} style={{ filter: `drop-shadow(0 0 4px ${hex}88)`, transition: 'stroke-dashoffset 0.6s ease' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[14px] font-bold" style={{ color: hex }}>{pct}%</span>
        {label && <span className="text-[8px] text-gray-500">{label}</span>}
      </div>
    </div>
  );
}

// 迷你关系星图：中心"你" + 共同时刻的光点 + 连线
function MiniStarMap({ moments, personName, hex }) {
  const dots = (moments || []).slice(0, 12);
  const cx = 60, cy = 60;
  return (
    <div className="relative mx-auto" style={{ width: 120, height: 120 }}>
      <svg width="120" height="120" className="absolute inset-0">
        <circle cx={cx} cy={cy} r="46" fill="none" stroke={`${hex}22`} strokeWidth="1" />
        <circle cx={cx} cy={cy} r="30" fill="none" stroke={`${hex}18`} strokeWidth="1" />
        {dots.map((m, i) => {
          const ang = (i / Math.max(1, dots.length)) * Math.PI * 2 - Math.PI / 2;
          const rr = 30 + (i % 3) * 8;
          const x = cx + Math.cos(ang) * rr;
          const y = cy + Math.sin(ang) * rr;
          const dotHex = { warm: '#e0b46e', calm: '#9fb0c8', tense: '#d98a8a', mixed: '#a794cf' }[m.mood] || hex;
          return (
            <g key={m.id}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke={`${dotHex}33`} strokeWidth="1" />
              <circle cx={x} cy={y} r={i === dots.length - 1 ? 4 : 2.6} fill={dotHex} className="mini-star-pulse" style={{ filter: `drop-shadow(0 0 3px ${dotHex})` }} />
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r="9" fill={`${hex}33`} stroke={hex} strokeWidth="1.5" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold" style={{ color: '#fff' }}>你</span>
    </div>
  );
}

const MOODS = [
  { id: 'happy', label: '开心', hex: '#e0b46e' },
  { id: 'neutral', label: '平静', hex: '#9fb0c8' },
  { id: 'tired', label: '疲惫', hex: '#7fc4ae' },
  { id: 'anxious', label: '焦虑', hex: '#d98a8a' },
  { id: 'sad', label: '低落', hex: '#8fa4d4' },
  { id: 'angry', label: '烦躁', hex: '#d99a7a' },
  { id: 'lost', label: '迷茫', hex: '#a794cf' },
];
const SCENES = ['工作', '睡眠', '社交', '独处', '家人', '运动'];
const MOOD_DETAIL = {
  happy: ['释然', '满足', '雀跃', '感激'],
  neutral: ['安稳', '放空', '专注', '无感'],
  tired: ['乏力', '倦怠', '头昏', '撑不住'],
  anxious: ['忐忑', '担心', '心慌', '坐立难安'],
  sad: ['失落', '委屈', '孤单', '想哭'],
  angry: ['不满', '烦躁', '憋屈', '恼火'],
  lost: ['困惑', '犹豫', '没方向', '飘着'],
};

// 每个星灵的"人味"文案（高级克制，不是emoji/诗意空话）
const PERSONA = {
  Mind: { quote: '别想能不能，先想要不要。', tone: '就今天这一步，我盯着你。' },
  Spirit: { quote: '原样丢给我，我哪也不去。', tone: '情绪不用赶走，我陪它坐一会儿。' },
  Vocation: { quote: '哭完了就去喝水。我说真的。', tone: '行了，别矫情，去躺着。' },
  Body: { quote: '别急，坐下来，我们慢慢捋清楚。', tone: '我看着都替你绷着，松一松肩。' },
};

function ripples(count, hex) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: count }).map((_, i) => (
        <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: hex, opacity: 0.35 + i * 0.15 }} />
      ))}
    </div>
  );
}

// =============================================================
// 星灵能力面板（人格化 + 动画 + 说明 + 联动）
// =============================================================
export default function SpiritAbilityPanel({ domain, onClose, onChanged }) {
  const sp = SPIRITS[domain] || SPIRITS.Mind;
  const persona = PERSONA[domain];
  const [detailId, setDetailId] = useState(null);
  const [session, setSession] = useState(null);
  const [surprise, setSurprise] = useState(null);
  const [achievement, setAchievement] = useState(null); // 新达成的成就（庆祝弹层）
  const [showAchievements, setShowAchievements] = useState(false);

  // 统一刷新：同步成就，有新达成则弹庆祝层
  const refresh = () => {
    onChanged?.();
    const newly = syncAchievements();
    if (newly.length) setAchievement(newly[0]);
  };

  // 星系联动：触发一次雕刻 → 点亮星域 + 可能长星；有惊喜时冒出星灵一句话
  const linkGalaxy = (text, emotion, d, visitName) => {
    const result = imprint({ text, emotion, domain: d });
    if (result.newStar) {
      setSurprise({ title: '一颗新的恒星诞生了', line: `「${result.newStar.name}」被写进了你的星空。`, hex: sp.hex });
    } else if (visitName && Math.random() < 0.35) {
      setSurprise({ title: `${sp.title}说`, line: persona.tone, hex: sp.hex });
    }
    refresh();
    return result;
  };

  return (
    <div className="fixed inset-0 z-[68] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-sheet-up relative flex h-[88vh] w-full max-w-[560px] flex-col rounded-t-3xl overflow-hidden"
        style={{ background: 'linear-gradient(180deg, #121722, #0c0f17)', border: '1px solid rgba(255,255,255,0.08)', borderBottom: 'none' }}>

        {/* 头部：星灵形象 + 关闭/成就 */}
        <div className="panel-head-glow relative shrink-0 px-5 pt-4 pb-3"
          style={{ borderBottom: `1px solid ${sp.hex}1f`, ['--head-glow']: `${sp.hex}1f` }}>
          <div className="flex items-center gap-3">
            <SpiritAvatar domain={domain} size={44} />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold text-gray-100">{abilityTitle(domain)}</div>
              <div className="text-[10px] text-gray-500">{sp.name} · {sp.title}</div>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <button onClick={() => setShowAchievements(true)} className="btn-ghost h-8 px-2.5 rounded-lg text-[11px]" title="成就">✦ 成就</button>
              <button onClick={onClose} className="btn-ghost h-8 w-8 rounded-lg text-[13px]">✕</button>
            </div>
          </div>
        </div>

        {/* 内容 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <FeatureHero domain={domain} sp={sp} persona={persona} />
          <div className="mt-4 flex flex-col gap-4">
            {domain === 'Mind' && <MoodLog onLink={linkGalaxy} onChanged={refresh} />}
            {domain === 'Spirit' && <Relationship onLink={linkGalaxy} onChanged={refresh} sp={sp} />}
            {domain === 'Vocation' && <Goals onLink={linkGalaxy} onChanged={refresh} onOpenStar={setDetailId} sp={sp} />}
            {domain === 'Body' && <SlowDown onOpenSession={setSession} onChanged={refresh} sp={sp} />}
          </div>
        </div>
      </div>

      {/* 惊喜事件浮层 */}
      {surprise && (
        <div className="fixed inset-x-0 top-16 z-[97] flex justify-center px-4">
          <div className="rise-in flex items-center gap-3 rounded-xl px-4 py-3 shadow-xl"
            style={{ background: '#161c28', border: `1px solid ${surprise.hex}55`, maxWidth: 380 }}>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: surprise.hex, boxShadow: `0 0 10px ${surprise.hex}` }} />
            <div>
              <div className="text-[10px]" style={{ color: surprise.hex }}>{surprise.title}</div>
              <div className="mt-0.5 text-[12px] text-gray-200">{surprise.line}</div>
            </div>
          </div>
        </div>
      )}

      {/* 成就达成庆祝弹层 */}
      {achievement && (
        <div className="fixed inset-0 z-[99] flex items-center justify-center px-6" onClick={() => { claimAchievement(achievement.id); setAchievement(null); }}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div className="achievement-celebrate relative w-full max-w-[340px] rounded-2xl px-6 py-8 text-center"
            style={{ background: 'linear-gradient(165deg, #1a2130, #0e121c)', border: `1px solid ${achievement.hex}55` }}>
            <div className="achievement-glow mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full text-[36px]"
              style={{ background: `radial-gradient(circle at 42% 38%, ${achievement.hex}66, ${achievement.hex}18)`, color: achievement.hex, boxShadow: `0 0 40px ${achievement.hex}55` }}>
              {achievement.icon}
            </div>
            <div className="text-[10px] tracking-[0.3em]" style={{ color: achievement.hex }}>成就达成</div>
            <div className="mt-2 text-[20px] font-semibold text-gray-100">{achievement.name}</div>
            <p className="mt-1 text-[12px] text-gray-500">{achievement.desc}</p>
            <div className="mt-5 rounded-xl px-4 py-3" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="text-[10px] text-gray-600">奖励</div>
              <p className="mt-1 text-[13px]" style={{ color: achievement.hex }}>{achievement.reward}</p>
            </div>
            <button onClick={() => { claimAchievement(achievement.id); setAchievement(null); }} className="btn-primary mt-6 w-full py-2.5 text-[13px]">收下</button>
          </div>
        </div>
      )}

      {/* 成就列表 */}
      {showAchievements && (
        <AchievementSheet onClose={() => setShowAchievements(false)} />
      )}

      {detailId && <StarDetail starId={detailId} onClose={() => setDetailId(null)} onChanged={refresh} />}
      {session === 'breathe' && <BreathSession minutes={3} onClose={() => setSession(null)} onDone={() => { setSession(null); refresh(); }} />}
      {session === 'relax' && <RelaxSession onClose={() => setSession(null)} onDone={() => { setSession(null); refresh(); }} />}
      {session === 'unload' && <UnloadSession onClose={() => setSession(null)} onDone={() => { setSession(null); refresh(); }} />}
    </div>
  );
}

// 成就列表（可查看所有成就和解锁状态）
function AchievementSheet({ onClose }) {
  const [list, setList] = useState(() => achievementList());
  const unlocked = list.filter((a) => a.unlocked).length;
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-sheet-up relative flex max-h-[80vh] w-full max-w-[560px] flex-col rounded-t-3xl"
        style={{ background: 'linear-gradient(180deg, #141a26, #0c0f17)', border: '1px solid rgba(255,255,255,0.08)', borderBottom: 'none' }}>
        <div className="flex shrink-0 items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <div className="text-[16px] font-semibold text-gray-100">成就</div>
            <div className="text-[11px] text-gray-500 mt-0.5">已解锁 {unlocked} / {list.length}</div>
          </div>
          <button onClick={onClose} className="btn-ghost h-8 w-8 rounded-lg text-[13px]">✕</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-col gap-2">
            {list.map((a) => (
              <div key={a.id} className="data-card flex items-center gap-3" style={{ opacity: a.unlocked ? 1 : 0.45 }}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[20px]"
                  style={{ background: `${a.hex}18`, color: a.hex }}>{a.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium text-gray-100">{a.name}</span>
                    {a.unlocked && <span className="text-[10px]" style={{ color: a.hex }}>{a.claimed ? '已领取' : '可领取'}</span>}
                  </div>
                  <p className="mt-0.5 text-[11px] text-gray-500">{a.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function abilityTitle(d) {
  return { Mind: '心情日志', Spirit: '关系星图', Vocation: '目标与习惯', Body: '慢下来' }[d] || '';
}
function abilityHelp(d) {
  return {
    Mind: '花 5 秒记下此刻的心情。记下的每一笔，栖都接住——它会热血地陪你把情绪烧成往前走的劲儿，也会点亮你星空里对应的星域。',
    Spirit: '把和重要的人的共同时刻，慢慢拼成一张只属于你们的星图。汐会陪你细细感受关系里的温度，也陪你看清它。',
    Vocation: '把「想做的事」拆成今天就能迈出的一步。别拖，起来干——焰会盯着你，也会第一个为你骄傲。',
    Body: '累了就停下来。三个练习，陪你把紧绷的身体一点点松开——就像眠说的，别急，慢慢来。',
  }[d] || '';
}

function SectionTitle({ children, sub }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <div className="section-title">{children}</div>
      {sub && <span className="text-[10px] text-gray-600">{sub}</span>}
    </div>
  );
}

function Toast({ text }) {
  if (!text) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-[95] flex justify-center px-4">
      <div className="fade-in rounded-lg px-4 py-2 text-center text-[12px]" style={{ background: '#1a1f2e', border: '1px solid rgba(255,255,255,0.1)', color: '#e5e7eb' }}>{text}</div>
    </div>
  );
}

// =============================================================
// 关系星图（汐）：共同时刻 → 共同星球 + 共情感受
// =============================================================
function Relationship({ onLink, onChanged, sp }) {
  const mapHex = '#b58bff';
  const [st, setSt] = useState(() => relationshipState());
  const [name, setName] = useState(st.person?.name || '');
  const [relation, setRelation] = useState(st.person?.relation || '');
  const [text, setText] = useState('');
  const [mood, setMood] = useState('warm');
  const [toast, setToast] = useState('');

  const reload = () => { setSt(relationshipState()); onChanged?.(); };
  const doSetPerson = () => {
    if (!name.trim()) return;
    setPerson(name, relation);
    reload(); setToast(`记住了 ${name}`); setTimeout(() => setToast(''), 1800);
  };
  const doAddMoment = () => {
    if (!text.trim()) return;
    addMoment(text, mood);
    // 星系联动：共同时刻点亮 Vocation 星域（关系属于心的热望），偶尔长星
    onLink(`和一个重要的人：${text}`, mood === 'tense' ? 'anxious' : mood === 'calm' ? 'neutral' : 'happy', 'Vocation', true);
    setText(''); reload(); setToast('这个时刻，存进了你们的星图'); setTimeout(() => setToast(''), 2000);
  };

  const insight = relationshipInsight();

  return (
    <div className="flex flex-col gap-4">
      {/* 未设置人物 */}
      {!st.person ? (
        <div className="rise-in data-card">
          <SectionTitle sub="第一步">这个人是谁？</SectionTitle>
          <p className="mb-3 text-[12px] leading-relaxed text-gray-500">先写下一个你想一起看这片星空的人。可以是一个名字，也可以只是一个称呼。</p>
          <div className="flex gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="TA 的名字或称呼"
              className="min-w-0 flex-1 rounded-lg px-3 py-2 text-[12px] text-gray-100 placeholder:text-gray-600 focus:outline-none"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }} />
            <input value={relation} onChange={(e) => setRelation(e.target.value)} placeholder="关系（可选）"
              className="w-24 rounded-lg px-3 py-2 text-[12px] text-gray-100 placeholder:text-gray-600 focus:outline-none"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }} />
          </div>
          <button onClick={doSetPerson} disabled={!name.trim()} className="btn-primary mt-3 w-full py-2.5 text-[12px]">写下这个人</button>
        </div>
      ) : (
        <>
          {/* 关系星图可视化：中心是你，每个共同时刻是一颗星 */}
          <div className="rise-in data-card" style={{ borderColor: `${mapHex}33` }}>
            <SectionTitle sub={`${st.count} 颗星 → 一张星图`}>你和{st.person.name}的星图</SectionTitle>
            <MiniStarMap moments={st.moments} personName={st.person.name} hex={mapHex} />
            <p className="mt-2 text-center text-[11px] text-gray-400">
              {st.count === 0 ? '还没有星。记下第一个共同时刻，它就会亮起来。'
                : `${st.person.relation || '重要的人'} · 你们已经走了 ${st.count} 步`}
            </p>
            <div className="mt-2 flex justify-center">
              <button onClick={() => { setPerson('', ''); reload(); }} className="text-[10px] text-gray-600">更换这个人</button>
            </div>
          </div>

          {/* 汐的观察 */}
          <div className="rise-in data-card card-accent" style={{ ['--accent']: 'rgba(181,139,255,0.6)' }}>
            <SectionTitle sub="汐的观察">读懂一点</SectionTitle>
            <p className="text-[13px] leading-relaxed text-gray-200">{insight.line}</p>
          </div>

          {/* 记录共同时刻 */}
          <div className="rise-in data-card">
            <SectionTitle sub="每记一笔，星图多一颗星">记下共同时刻</SectionTitle>
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={`和${st.person.name}之间，发生了什么？`}
              className="h-20 w-full resize-none rounded-lg px-3 py-2 text-[12px] leading-relaxed text-gray-100 placeholder:text-gray-600 focus:outline-none"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }} />
            <div className="mt-2 flex gap-1.5">
              {MOMENT_MOODS.map((m) => (
                <button key={m.id} onClick={() => setMood(m.id)} className={`chip flex-1 justify-center ${mood === m.id ? '' : 'opacity-50'}`}
                  style={mood === m.id ? { color: '#e5e7eb' } : {}}>{m.label}</button>
              ))}
            </div>
            <button onClick={doAddMoment} disabled={!text.trim()} className="btn-primary mt-3 w-full py-2.5 text-[12px]">存进星图</button>
          </div>

          {/* 时刻列表 */}
          {st.moments.length > 0 && (
            <div className="rise-in data-card">
              <SectionTitle sub={`${st.count} 个`}>共同的星球</SectionTitle>
              <div className="flex flex-col gap-2">
                {st.moments.slice(0, 8).map((m) => {
                  const hex = { warm: '#e0b46e', calm: '#9fb0c8', tense: '#d98a8a', mixed: '#a794cf' }[m.mood] || '#9fb0c8';
                  return (
                    <div key={m.id} className="flex items-start gap-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', paddingBottom: 8 }}>
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: hex }} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] leading-relaxed text-gray-300">{m.text}</p>
                        <div className="text-[10px] text-gray-600 mt-0.5">{MOMENT_MOODS.find((x) => x.id === m.mood)?.label} · {new Date(m.at).toLocaleDateString()}</div>
                      </div>
                      <button onClick={() => { removeMoment(m.id); reload(); }} className="text-[10px] text-gray-700">删</button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
      <Toast text={toast} />
    </div>
  );
}

// =============================================================
// 心情日志（栖）：一键记录 + 强度 + 细化 + 专属回应 + 天气图
// =============================================================
function MoodLog({ onLink, onChanged }) {
  const [picked, setPicked] = useState(null);
  const [detail, setDetail] = useState(null);
  const [intensity, setIntensity] = useState(3);
  const [scene, setScene] = useState(null);
  const [toast, setToast] = useState('');
  const [reply, setReply] = useState('');
  const [version, setVersion] = useState(0);
  const [moodAnim, setMoodAnim] = useState(null); // 记录时的全屏情绪涟漪

  const trend = trendData(30);
  const month = monthlySummary();
  const tags = allSceneTags();

  const doRecord = () => {
    if (!picked) return;
    const moodMeta = MOODS.find((m) => m.id === picked);
    logMood(picked, EMOTION_DOMAIN[picked] || 'Mind');
    if (scene) addSceneTag(scene);
    onLink(detail ? `${detail}，${intensity}分` : '记下此刻心情', picked, EMOTION_DOMAIN[picked] || 'Mind', false);
    setReply(moodReply(picked, intensity, detail));
    setMoodAnim({ label: detail || moodMeta?.label || '记下了', hex: moodMeta?.hex || '#a794cf' });
    setVersion((v) => v + 1);
    onChanged?.();
    setPicked(null); setDetail(null); setScene(null);
    setTimeout(() => setReply(''), 4000);
    setTimeout(() => setMoodAnim(null), 1800);
  };

  return (
    <>
      {/* 记录时的全屏情绪涟漪仪式 */}
      {moodAnim && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center pointer-events-none">
          <div className="mood-ceremony-ripple absolute rounded-full" style={{ border: `1px solid ${moodAnim.hex}` }} />
          <div className="mood-ceremony-ripple absolute rounded-full" style={{ border: `1px solid ${moodAnim.hex}`, animationDelay: '0.25s' }} />
          <div className="mood-ceremony-word rise-in text-[24px] font-light tracking-wide" style={{ color: moodAnim.hex, textShadow: `0 0 30px ${moodAnim.hex}88` }}>
            {moodAnim.label}
          </div>
        </div>
      )}
      <div className="flex flex-col gap-4" key={version}>
      {/* 栖的回应 */}
      {reply && (
        <div className="rise-in data-card card-accent flex items-center gap-3" style={{ ['--accent']: 'rgba(111,180,255,0.7)' }}>
          <SpiritAvatar domain="Mind" size={40} />
          <div>
            <div className="text-[10px]" style={{ color: '#6fb4ff' }}>栖</div>
            <p className="mt-0.5 text-[13px] text-gray-200">{reply}</p>
          </div>
        </div>
      )}

      {/* 一键记录：光球矩阵，点亮此刻的心情 */}
      <div className="rise-in data-card">
        <SectionTitle sub="点亮一个光球">此刻，你感觉如何？</SectionTitle>
        <div className="grid grid-cols-4 gap-2.5">
          {MOODS.map((m) => {
            const active = picked === m.id;
            return (
              <button key={m.id} onClick={() => { setPicked(active ? null : m.id); setDetail(null); }}
                className="mood-orb flex flex-col items-center justify-center gap-1 rounded-2xl py-3 transition"
                style={{
                  background: active ? `radial-gradient(circle at 42% 34%, ${m.hex}cc, ${m.hex}22)` : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${active ? m.hex : `${m.hex}33`}`,
                  boxShadow: active ? `0 0 22px ${m.hex}55, inset 0 1px 0 rgba(255,255,255,0.2)` : 'none',
                }}>
                <span className="h-3 w-3 rounded-full" style={{ background: m.hex, boxShadow: active ? `0 0 10px ${m.hex}` : 'none' }} />
                <span className="text-[11px]" style={{ color: active ? '#fff' : '#9aa5bb' }}>{m.label}</span>
              </button>
            );
          })}
        </div>
        {picked && (
          <div className="mt-3 flex flex-col gap-2.5">
            {/* 细化情绪 */}
            <div className="flex flex-wrap gap-1.5">
              {(MOOD_DETAIL[picked] || []).map((d) => (
                <button key={d} onClick={() => setDetail(detail === d ? null : d)} className={`chip ${detail === d ? '' : 'opacity-60'}`}
                  style={detail === d ? { color: '#e5e7eb' } : {}}>{d}</button>
              ))}
            </div>
            {/* 强度 */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-gray-500">强度</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setIntensity(n)} className="h-5 w-5 rounded text-[10px]"
                  style={{ background: n <= intensity ? (MOODS.find((m) => m.id === picked)?.hex || '#9fb0c8') : 'rgba(255,255,255,0.06)', color: n <= intensity ? '#0b0e17' : '#6b7280' }}>{n}</button>
              ))}
            </div>
            {/* 场景 */}
            <div className="flex flex-wrap gap-1.5">
              {SCENES.map((s) => (
                <button key={s} onClick={() => setScene(scene === s ? null : s)} className={`chip ${scene === s ? '' : 'opacity-50'}`}
                  style={scene === s ? { color: '#e5e7eb' } : {}}>{s}</button>
              ))}
            </div>
            <button onClick={doRecord} className="btn-primary w-full py-2.5 text-[12px]">记下来 · 栖帮你扛起来</button>
          </div>
        )}
      </div>

      {/* 月度小结 */}
      {month.total > 0 && (
        <div className="rise-in data-card">
          <SectionTitle sub={`共 ${month.total} 条`}>{month.month}的心情天气</SectionTitle>
          <div className="mb-3 flex h-2 w-full overflow-hidden rounded-full">
            <span style={{ width: `${month.pctPositive}%`, background: '#e0b46e' }} />
            <span style={{ width: `${month.pctCalm}%`, background: '#9fb0c8' }} />
            <span style={{ width: `${month.pctNegative}%`, background: '#8fa4d4' }} />
          </div>
          <div className="flex justify-between text-[10px]">
            <span style={{ color: '#e0b46e' }}>晴 {month.pctPositive}%</span>
            <span style={{ color: '#9fb0c8' }}>平静 {month.pctCalm}%</span>
            <span style={{ color: '#8fa4d4' }}>阴 {month.pctNegative}%</span>
          </div>
        </div>
      )}

      {/* 心情星轨：把每天的心情连成一条星线，暖金星 / 银白平静 / 冷蓝低落 */}
      <div className="rise-in data-card">
        <SectionTitle sub="近 30 天 · 每一天都是一颗星">心情星轨</SectionTitle>
        {(() => {
          const pts = trend
            .map((d, i) => ({ ...d, x: 8 + (i / (trend.length - 1)) * 284, y: 46 - (d.tone ?? 0) * 34 }))
            .filter((d) => d.tone !== null && d.count > 0);
          if (pts.length === 0) {
            return (
              <div className="flex h-[92px] flex-col items-center justify-center gap-1.5 rounded-xl" style={{ background: 'rgba(255,255,255,0.02)' }}>
                <span className="text-[18px]" style={{ color: '#8fa4d4' }}>✧</span>
                <p className="text-[11px] text-gray-500">还没有心情轨迹，记下第一条吧</p>
              </div>
            );
          }
          const line = pts.map((d, i) => `${i === 0 ? 'M' : 'L'}${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' ');
          const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},78 L${pts[0].x.toFixed(1)},78 Z`;
          const starColor = (tone) => tone > 0.15 ? '#e0b46e' : tone < -0.15 ? '#8fa4d4' : '#c3cede';
          return (
            <>
              <svg viewBox="0 0 300 92" className="w-full" style={{ height: 92 }} preserveAspectRatio="none">
                <defs>
                  <linearGradient id="moodArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e0b46e" stopOpacity="0.22" />
                    <stop offset="50%" stopColor="#9fb0c8" stopOpacity="0.12" />
                    <stop offset="100%" stopColor="#8fa4d4" stopOpacity="0.05" />
                  </linearGradient>
                </defs>
                {/* 平静基准线 */}
                <line x1="0" y1="46" x2="300" y2="46" stroke="rgba(255,255,255,0.1)" strokeDasharray="3 4" strokeWidth="1" />
                <path d={area} fill="url(#moodArea)" />
                <path d={line} fill="none" stroke="rgba(195,206,222,0.55)" strokeWidth="1.4" strokeLinejoin="round" />
                {pts.map((d, i) => {
                  const c = starColor(d.tone);
                  return <g key={d.key}>
                    <circle cx={d.x} cy={d.y} r="4.5" fill={c} opacity="0.16" />
                    <circle cx={d.x} cy={d.y} r="2.1" fill={c}>
                      <title>{`${d.label} · ${d.tone > 0.15 ? '晴朗' : d.tone < -0.15 ? '低落' : '平静'} · ${d.count} 条`}</title>
                    </circle>
                  </g>;
                })}
              </svg>
              <div className="mt-1.5 flex justify-between text-[9px] text-gray-600">
                <span style={{ color: '#8fa4d4' }}>✦ 低落</span>
                <span style={{ color: '#c3cede' }}>平静</span>
                <span style={{ color: '#e0b46e' }}>晴朗 ✦</span>
              </div>
            </>
          );
        })()}
      </div>

      {tags.length > 0 && (
        <div className="rise-in data-card">
          <SectionTitle sub="常在这些场景记录">触发场景</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {tags.slice(0, 6).map((t) => <span key={t.tag} className="chip text-gray-400">{t.tag} · {t.count}</span>)}
          </div>
        </div>
      )}
      <Toast text={toast} />
      </div>
    </>
  );
}

// 栖的专属回应（基于上下文，非随机模板；热血口吻、少提问）
function moodReply(emotion, intensity, detail) {
  const g = galaxySummary();
  const sameEmotion = (g.moods || []).filter((m) => m.emotion === emotion).length;
  if (sameEmotion === 1) return `第一次记下「${detail || emotion}」。敢认下它，就是往前走了一步——我记着了。`;
  if (intensity >= 4) return `这么猛的情绪，扛着不轻松。先记下，剩下的劲儿我陪你使出来。`;
  if (sameEmotion >= 3) return `这感觉最近总来缠你，我盯上了。记一笔，咱们慢慢把它摁下去。`;
  return '记下了。情绪敢说出来，就已经赢了一半——接着往下走。';
}

// =============================================================
// 目标与习惯（焰）：里程碑 + 今日行动 + 复盘 + 历史轨迹
// =============================================================
function Goals({ onLink, onChanged, onOpenStar, sp }) {
  const [st, setSt] = useState(() => wishState());
  const [newGoal, setNewGoal] = useState('');
  const [openWish, setOpenWish] = useState(null);
  const [stepText, setStepText] = useState('');
  const [reviewId, setReviewId] = useState(null);
  const [reviewText, setReviewText] = useState('');
  const [toast, setToast] = useState('');

  const reload = () => { setSt(wishState()); onChanged?.(); };
  const actions = todayActions();
  const doneWishes = st.wishes.filter((w) => w.status === 'done');

  const doAddGoal = () => {
    if (!newGoal.trim()) return;
    makeWish(newGoal, ''); setNewGoal(''); reload();
  };
  const doAddStep = (id) => {
    if (!stepText.trim()) return;
    addStep(id, stepText); setStepText(''); reload();
  };
  const doComplete = (w) => {
    completeWish(w.id);
    onLink(`完成目标：${w.name}`, 'happy', 'Vocation', true);
    setToast('好样的。一颗恒星为你点亮了。');
    reload(); setTimeout(() => setToast(''), 2600);
  };
  const doReview = (id) => { reviewWish(id, reviewText); setReviewId(null); setReviewText(''); reload(); };

  return (
    <div className="flex flex-col gap-4">
      {/* 焰的今日 push（嘴硬务实、关心身体） */}
      <div className="rise-in data-card card-accent" style={{ ['--accent']: 'rgba(230,175,110,0.7)' }}>
        <div className="flex items-center gap-3">
          <SpiritAvatar domain="Vocation" size={40} />
          <div>
            <div className="text-[10px]" style={{ color: '#e0b46e' }}>焰</div>
            <p className="mt-0.5 text-[13px] text-gray-200">{actions.length ? '目标定了就别磨蹭——先把饭吃了，再干。' : '想做点什么就定下来，别光想。饿着肚子想不出好事。'}</p>
          </div>
        </div>
      </div>

      {/* 今日行动 */}
      <div className="rise-in data-card">
        <SectionTitle sub="今天能做的">下一步</SectionTitle>
        {actions.length === 0 ? (
          <p className="text-[12px] text-gray-500">还没有进行中的目标。添加一个，再拆出第一步。</p>
        ) : (
          <div className="flex flex-col gap-2">
            {actions.slice(0, 3).map((a) => (
              <div key={a.stepId} className="flex items-center gap-2">
                <button className="check-box" onClick={() => { toggleStep(a.wishId, a.stepId); reload(); }} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] text-gray-200 truncate">{a.text}</div>
                  <div className="text-[10px] text-gray-500 truncate">来自：{a.wishName}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 进度环 + 数据条 */}
      <div className="rise-in data-card flex items-center gap-4">
        <ProgressRing
          pct={st.wishes.length ? Math.round((st.doneCount / st.wishes.length) * 100) : 0}
          hex="#e0b46e" size={72} label="完成度"
        />
        <div className="flex-1">
          <div className="mb-2 text-[11px] text-gray-400">你的星空已经为这些事亮过：</div>
          <div className="stat-row" style={{ gap: 6 }}>
            <div className="stat-box"><div className="stat-num">{st.doneCount}</div><div className="stat-label">已完成</div></div>
            <div className="stat-box"><div className="stat-num">{st.doingCount}</div><div className="stat-label">进行中</div></div>
            <div className="stat-box"><div className="stat-num">{st.pendingCount}</div><div className="stat-label">未开始</div></div>
          </div>
        </div>
      </div>

      {/* 新建 */}
      <div className="rise-in flex gap-2">
        <input value={newGoal} onChange={(e) => setNewGoal(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doAddGoal()}
          placeholder="想做成的一件事" className="min-w-0 flex-1 rounded-lg px-3 py-2 text-[12px] text-gray-100 placeholder:text-gray-600 focus:outline-none"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }} />
        <button onClick={doAddGoal} disabled={!newGoal.trim()} className="btn-primary px-4 py-2 text-[12px]">添加</button>
      </div>

      {/* 目标列表 */}
      <div className="flex flex-col gap-2.5">
        {st.wishes.length === 0 ? (
          <div className="rise-in data-card text-center py-6 text-[12px] text-gray-500">写下第一个目标，然后拆出今天能做的一步。</div>
        ) : st.wishes.map((w) => {
          const prog = goalProgress(w);
          const done = w.status === 'done';
          const expanded = openWish === w.id;
          return (
            <div key={w.id} className="rise-in data-card">
              <div className="flex items-center gap-2">
                <button className="check-box" style={done ? { background: '#e0b46e', borderColor: '#e0b46e', color: '#0b0e17' } : {}}
                  onClick={() => { if (!done) doComplete(w); }}>{done ? '✓' : ''}</button>
                <div className="min-w-0 flex-1" onClick={() => setOpenWish(expanded ? null : w.id)} style={{ cursor: 'pointer' }}>
                  <div className={`text-[13px] font-medium truncate ${done ? 'text-gray-500 line-through' : 'text-gray-100'}`}>{w.name}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">{prog.total ? `${prog.done}/${prog.total} 步 · ${prog.pct}%` : '未拆步骤'}{w.due ? ` · 截止 ${w.due}` : ''}</div>
                </div>
                <button onClick={() => setOpenWish(expanded ? null : w.id)} className="text-[11px] text-gray-500 px-2">{expanded ? '收起' : '详情'}</button>
              </div>
              {prog.total > 0 && <div className="progress-track h-1 mt-2"><div className="progress-fill" style={{ width: `${prog.pct}%`, background: done ? '#e0b46e' : '#6fa5e6' }} /></div>}
              {expanded && (
                <div className="mt-3 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  {(w.checklist || []).map((s) => (
                    <div key={s.id} className="check-item">
                      <button className={`check-box ${s.done ? 'done' : ''}`} onClick={() => { toggleStep(w.id, s.id); reload(); }}>{s.done ? '✓' : ''}</button>
                      <span className={`flex-1 text-[12px] ${s.done ? 'text-gray-500 line-through' : 'text-gray-200'}`}>{s.text}</span>
                      <button onClick={() => { removeStep(w.id, s.id); reload(); }} className="text-[10px] text-gray-600">删</button>
                    </div>
                  ))}
                  {!done && (
                    <div className="mt-2 flex gap-2">
                      <input value={stepText} onChange={(e) => setStepText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doAddStep(w.id)}
                        placeholder="拆一个具体的小步骤" className="min-w-0 flex-1 rounded-lg px-3 py-1.5 text-[11px] text-gray-100 placeholder:text-gray-600 focus:outline-none"
                        style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }} />
                      <button onClick={() => doAddStep(w.id)} disabled={!stepText.trim()} className="btn-ghost px-3 py-1.5 text-[11px]">加步骤</button>
                    </div>
                  )}
                  {!done && (
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-[10px] text-gray-500">截止日期</span>
                      <input type="date" value={w.due || ''} onChange={(e) => { setWishDue(w.id, e.target.value); reload(); }}
                        className="rounded-lg px-2 py-1 text-[11px] text-gray-300 focus:outline-none"
                        style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', colorScheme: 'dark' }} />
                    </div>
                  )}
                  {done && (
                    <div className="mt-2">
                      {w.review ? <p className="evidence">复盘：{w.review}</p>
                        : reviewId === w.id ? (
                          <div className="flex gap-2">
                            <input value={reviewText} onChange={(e) => setReviewText(e.target.value)} placeholder="做成这件事，你学到了什么？"
                              className="min-w-0 flex-1 rounded-lg px-3 py-1.5 text-[11px] text-gray-100 placeholder:text-gray-600 focus:outline-none"
                              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }} />
                            <button onClick={() => doReview(w.id)} className="btn-primary px-3 py-1.5 text-[11px]">保存</button>
                          </div>
                        ) : <button onClick={() => setReviewId(w.id)} className="text-[11px]" style={{ color: '#e0b46e' }}>写下复盘 →</button>}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 里程碑（已完成的轨迹） */}
      {doneWishes.length > 0 && (
        <div className="rise-in data-card">
          <SectionTitle sub={`${doneWishes.length} 个`}>你走过的路</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {doneWishes.map((w) => <span key={w.id} className="chip" style={{ color: '#e0b46e' }}>✓ {w.name}</span>)}
          </div>
        </div>
      )}
      <Toast text={toast} />
    </div>
  );
}

// =============================================================
// 慢下来（眠）：三个带特效的练习 + 温柔数据
// =============================================================
function SlowDown({ onOpenSession, onChanged, sp }) {
  const [streak, setStreak] = useState(() => careStreak());
  const [todayDone, setTodayDone] = useState(() => caredToday());
  const [partStats, setPartStats] = useState(() => bodyPartStats());
  const [selectedPart, setSelectedPart] = useState(null);
  const [selectedLevel, setSelectedLevel] = useState('light');
  const [bed, setBed] = useState('23:00');
  const [wake, setWake] = useState('07:00');
  const [quality, setQuality] = useState(3);
  const [toast, setToast] = useState('');
  const [minutes, setMinutes] = useState(0);

  const reload = () => {
    setPartStats(bodyPartStats()); setTodayDone(caredToday()); setStreak(careStreak());
    setMinutes(practiceMinutes()); onChanged?.();
  };
  const doCheck = () => { checkCareToday(); reload(); setToast('今天，你对自己好了一点'); setTimeout(() => setToast(''), 2000); };
  const doLogPart = () => {
    if (!selectedPart) return;
    logBodyPart(selectedPart, selectedLevel); reload(); setSelectedPart(null);
    setToast('记下了。身体说的话，我听着'); setTimeout(() => setToast(''), 2000);
  };
  const doLogSleep = () => { logSleep({ bed, wake, quality }); reload(); setToast('睡眠记下了'); setTimeout(() => setToast(''), 1800); };

  return (
    <div className="flex flex-col gap-4">
      {/* 眠的问候 */}
      <div className="rise-in data-card card-accent flex items-center gap-3" style={{ ['--accent']: 'rgba(90,200,170,0.7)' }}>
        <SpiritAvatar domain="Body" size={40} />
        <div>
          <div className="text-[10px]" style={{ color: '#7fc4ae' }}>眠</div>
          <p className="mt-0.5 text-[13px] text-gray-200">累了就坐会儿，慢慢来，我把事情陪你捋直。</p>
        </div>
      </div>

      {/* 三个练习 */}
      <div>
        <SectionTitle sub="选一个，跟着做">三个小练习</SectionTitle>
        <div className="flex flex-col gap-2.5">
          {[
            { key: 'breathe', ...PRACTICES.breathe, action: () => onOpenSession('breathe') },
            { key: 'relax', ...PRACTICES.relax, action: () => onOpenSession('relax') },
            { key: 'unload', ...PRACTICES.unload, action: () => onOpenSession('unload') },
          ].map((p, i) => (
            <button key={p.key} onClick={p.action} className="rise-in data-card flex w-full items-center gap-3.5 text-left card-hover"
              style={{ borderLeft: `2px solid ${p.color}` }}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[22px]"
                style={{ background: `${p.color}18`, color: p.color }}>{p.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-gray-100">{p.name}</span>
                  <span className="text-[10px] text-gray-600">{practiceCount(p.key) > 0 ? `做过 ${practiceCount(p.key)} 次` : '第一次'}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-gray-500">{p.desc}</p>
              </div>
              <span className="text-[16px] text-gray-600">›</span>
            </button>
          ))}
        </div>
        {minutes > 0 && <p className="mt-2 text-[10px] text-gray-600">你已经陪自己练习了 {minutes} 分钟。</p>}
      </div>

      {/* 休息打卡：状态环 + 一周足迹 */}
      <div className="rise-in data-card">
        <SectionTitle sub={streak > 0 ? `连续 ${streak} 天` : '从今天开始'}>今天歇过了吗</SectionTitle>
        <div className="flex items-center gap-4 mb-3">
          <ProgressRing pct={todayDone ? 100 : 0} hex="#5ac8aa" size={64} label={todayDone ? '已歇' : '待歇'} />
          <div className="flex-1">
            <div className="mb-2 flex gap-1.5">
              {(() => {
                const days = careDayList();
                return Array.from({ length: 7 }).map((_, idx) => {
                  const d = new Date(Date.now() - (6 - idx) * 86400000);
                  const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  return <div key={k} className={`day-cell ${days.includes(k) ? 'filled' : ''}`}>{'日一二三四五六'[d.getDay()]}</div>;
                });
              })()}
            </div>
            <p className="text-[10px] text-gray-500">过去七天，你照顾了自己几回。</p>
          </div>
        </div>
        <button onClick={doCheck} disabled={todayDone} className={`w-full py-2 text-[12px] ${todayDone ? 'btn-ghost opacity-60' : 'btn-primary'}`}>
          {todayDone ? '✓ 今天已经好好歇过了' : '今天，好好歇一歇'}
        </button>
      </div>

      {/* 身体信号 */}
      <div className="rise-in data-card">
        <SectionTitle sub="最近 30 天">身体想说什么</SectionTitle>
        {partStats.list.length === 0 ? (
          <p className="text-[11px] text-gray-500 mb-2">还没记录。选一个部位，说说它的感觉。</p>
        ) : (
          <div className="flex flex-col gap-1.5 mb-3">
            {partStats.list.map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                <span className="text-[11px] text-gray-300 w-12">{p.label}</span>
                <div className="progress-track h-1.5 flex-1"><div className="progress-fill" style={{ width: `${Math.min(100, p.count * 12)}%`, background: PART_LEVELS.find((l) => l.id === p.dominant)?.hex || '#9fb0c8' }} /></div>
                <span className="text-[10px] text-gray-500 w-8 text-right">{p.count} 次</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {BODY_PARTS.map((p) => <button key={p.id} onClick={() => setSelectedPart(selectedPart === p.id ? null : p.id)}
            className={`chip ${selectedPart === p.id ? '' : 'opacity-60'}`} style={selectedPart === p.id ? { color: '#e5e7eb' } : {}}>{p.label}</button>)}
        </div>
        {selectedPart && (
          <div className="mt-2 flex items-center gap-2">
            <div className="flex gap-1.5 flex-1">
              {PART_LEVELS.map((l) => <button key={l.id} onClick={() => setSelectedLevel(l.id)} className={`chip ${selectedLevel === l.id ? '' : 'opacity-60'}`}
                style={selectedLevel === l.id ? { color: l.hex } : {}}>{l.label}</button>)}
            </div>
            <button onClick={doLogPart} className="btn-primary px-3 py-1.5 text-[11px]">记下</button>
          </div>
        )}
      </div>

      {/* 睡眠 */}
      <div className="rise-in data-card">
        <SectionTitle>睡眠</SectionTitle>
        <div className="flex gap-2 mb-2">
          <label className="flex-1 text-[11px] text-gray-500">入睡<input type="time" value={bed} onChange={(e) => setBed(e.target.value)} className="block w-full mt-1 rounded-lg px-2 py-1.5 text-[12px] text-gray-200 focus:outline-none" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', colorScheme: 'dark' }} /></label>
          <label className="flex-1 text-[11px] text-gray-500">起床<input type="time" value={wake} onChange={(e) => setWake(e.target.value)} className="block w-full mt-1 rounded-lg px-2 py-1.5 text-[12px] text-gray-200 focus:outline-none" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', colorScheme: 'dark' }} /></label>
        </div>
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[11px] text-gray-500">质量</span>
          {[1, 2, 3, 4, 5].map((q) => <button key={q} onClick={() => setQuality(q)} className="h-6 w-6 rounded text-[11px]"
            style={{ background: q <= quality ? '#5ac8aa' : 'rgba(255,255,255,0.06)', color: q <= quality ? '#0b0e17' : '#6b7280' }}>{q}</button>)}
        </div>
        <button onClick={doLogSleep} className="btn-ghost w-full py-2 text-[12px]">记下这一晚</button>
      </div>
      <Toast text={toast} />
    </div>
  );
}
