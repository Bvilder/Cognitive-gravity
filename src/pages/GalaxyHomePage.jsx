import React, { useState, useCallback, useEffect, useRef } from 'react';
import LiveGalaxy from '../components/LiveGalaxy.jsx';
import ExitMenu from '../components/ExitMenu.jsx';
import SpiritChatSheet from '../components/SpiritChatSheet.jsx';
import SpiritIntro from '../components/SpiritIntro.jsx';
import SpiritAbilityPanel from '../components/SpiritAbilityPanel.jsx';
import SpiritOrbit from '../components/SpiritOrbit.jsx';
import MyStarPanel from '../components/MyStarPanel.jsx';
import BottlePanel from '../components/BottlePanel.jsx';
import MoodQuizSheet from '../components/MoodQuizSheet.jsx';
import { galaxySummary, imprint, todayRecorded } from '../logic/galaxyStore.js';
import { DOMAINS, EMOTION_DOMAIN } from '../logic/galaxy.js';
import { SPIRIT_KEYS } from '../logic/spirits.js';
import { loadSpirits } from '../logic/spiritStore.js';
import { loadProgress, renameStar } from '../logic/progressStore.js';
import { starColorById } from '../logic/star.js';
import { getZhihuSession, buildGalaxyFromZhihu, logoutZhihu } from '../logic/zhihuAuth.js';

const INTRO_KEY = 'cgc.intro.v2'; // v2：加入功能引导（我的星球 / 漂流瓶 / 能力解锁）
const QUIZ_HINT_KEY = 'cgc.quiz.hint.v1'; // 首次进入引导用户使用「此刻」

// =============================================================
// 星系主界面（横向轨道版）
// 背景是活星系，前景是一条可左右滑的星灵轨道：四个滑面 = 四个星灵。
// 当前滑面放大居中，背景星域随之聚焦；点滑面进入专属对话。
// 顶部 HUD 放我的星球入口与Exit，底部 Dock 放其它功能。
// =============================================================
export default function GalaxyHomePage({ onExit }) {
  const [summary, setSummary] = useState(() => galaxySummary());
  const [spirits, setSpirits] = useState(() => loadSpirits());
  const [progress, setProgress] = useState(() => loadProgress({ decay: false }));
  const [orbitDomain, setOrbitDomain] = useState(SPIRIT_KEYS[0]); // 轨道当前滑面
  const [chatDomain, setChatDomain] = useState(null);
  const [abilityDomain, setAbilityDomain] = useState(null);
  const [myStarOpen, setMyStarOpen] = useState(false);
  const [bottleOpen, setBottleOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(() => {
    try { return !window.localStorage.getItem(INTRO_KEY); } catch { return true; }
  });
  // 首次进入引导：序章关闭后才可能弹出「此刻」提示
  const [quizHint, setQuizHint] = useState(() => {
    try { return !window.localStorage.getItem(QUIZ_HINT_KEY); } catch { return false; }
  });
  const [todayDone, setTodayDone] = useState(() => todayRecorded());
  const [zhihu, setZhihu] = useState({ loggedIn: false, profile: null });

  // 知乎登录态 + 授权即入驻（一次性）。未配置/未登录时静默跳过，不影响本地体验。
  const onboardedRef = useRef(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const session = await getZhihuSession();
      if (!alive) return;
      if (!session.loggedIn) return;
      setZhihu({ loggedIn: true, profile: session.profile || null });

      const onboardKey = `cgc.zhihu.onboarded.v1:${session.profile?.uid || 'anon'}`;
      let done = false;
      try { done = !!window.localStorage.getItem(onboardKey); } catch {}
      if (done || onboardedRef.current) return;
      onboardedRef.current = true;

      const seeded = await buildGalaxyFromZhihu();
      if (!alive || !seeded) return;
      // 用知乎数据给四星域做一次温和的初始 impression（每域最多一次）
      try {
        const { imprint } = await import('../logic/galaxyStore.js');
        Object.entries(seeded.intensity).forEach(([domain, strength]) => {
          if (strength > 0.8) imprint({ text: '来自知乎的共鸣', emotion: 'happy', domain });
        });
        window.localStorage.setItem(onboardKey, '1');
        setSummary(galaxySummary());
      } catch {}
    })();
    return () => { alive = false; };
  }, []);

  const star = progress.star || { name: '我的星球', colorId: 'azure' };
  const starColor = starColorById(star.colorId);
  const bonds = Object.fromEntries(SPIRIT_KEYS.map((k) => [k, spirits.spirits[k]?.bond || 0]));

  // 背景聚焦：聊天时聚焦对话中的星灵，否则聚焦轨道当前滑面
  const focusDomain = chatDomain || orbitDomain;

  const handleImprint = useCallback(() => {
    setSummary(galaxySummary());
    setSpirits(loadSpirits());
    setProgress(loadProgress({ decay: false }));
    setTodayDone(todayRecorded());
  }, []);

  const closeIntro = useCallback((name) => {
    setIntroOpen(false);
    if (name && name.trim()) setProgress(renameStar(name));
    try { window.localStorage.setItem(INTRO_KEY, '1'); } catch {}
  }, []);

  const dismissQuizHint = useCallback(() => {
    setQuizHint(false);
    try { window.localStorage.setItem(QUIZ_HINT_KEY, '1'); } catch {}
  }, []);

  const handleBottleReceived = useCallback((emotion) => {
    const domain = EMOTION_DOMAIN[emotion] || 'Mind';
    imprint({ text: '收到一只漂流瓶', emotion, domain });
    setSummary(galaxySummary());
  }, []);

  // 轨道上的两个入口：普通点=聊天；能力按钮=直接开能力面板
  const handleChat = useCallback((domain, openAbility) => {
    if (openAbility) {
      setAbilityDomain(domain);
    } else {
      setChatDomain(domain);
    }
  }, []);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-void">
      {/* 深空背景 */}
      <LiveGalaxy
        domains={bonds}
        stars={summary.stars}
        center={star}
        focus={{ domain: focusDomain }}
        bonds={bonds}
      />

      {/* 顶部 HUD */}
      <div className="relative z-30 shrink-0 px-4 pt-[max(14px,env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-[520px] items-center justify-between gap-3">
          <button
            onClick={() => setMyStarOpen(true)}
            className="hud-card flex items-center gap-2 text-left transition active:scale-95"
          >
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: `radial-gradient(circle at 38% 32%, #fff, rgba(${starColor.rgb},0.95))`, boxShadow: `0 0 14px rgba(${starColor.rgb},0.8)` }}
            />
            <span className="min-w-0">
              <span className="block truncate text-[12px] font-semibold text-gray-100">{star.name} · 第 {summary.days} 天</span>
              <span className="block text-[10px] text-gray-500">{todayDone ? '✓ 今天已记录' : '✦ 今日还没记录'} · {summary.stars.length} 颗星</span>
              {zhihu.loggedIn && zhihu.profile && (
                <span
                  className="mt-1 flex items-center gap-1.5"
                  title="点击退出知乎登录"
                  onClick={async (e) => { e.stopPropagation(); await logoutZhihu(); setZhihu({ loggedIn: false, profile: null }); }}
                >
                  {zhihu.profile.avatar && (
                    <img src={zhihu.profile.avatar} alt="" className="h-3.5 w-3.5 rounded-full object-cover" />
                  )}
                  <span className="truncate text-[9px] text-blue-300/80">知乎 · {zhihu.profile.name}</span>
                </span>
              )}
            </span>
          </button>
          <ExitMenu onExit={onExit} />
        </div>
      </div>

      {/* 四个发光星灵沿轨道旋转，中间星球放大后可聊天 */}
      <div className="relative z-10 min-h-0 flex-1">
        <SpiritOrbit
          spirits={spirits}
          initialIndex={Math.max(0, SPIRIT_KEYS.indexOf(orbitDomain))}
          onFocusDomain={setOrbitDomain}
          onChat={handleChat}
        />
      </div>

      {/* 底部功能 Dock */}
      <div className="relative z-30 shrink-0 flex justify-center px-4 pb-[max(18px,env(safe-area-inset-bottom))]">
        <div className="relative">
          {/* 首次进入：引导用户用「此刻」快速找到最适配的星灵 */}
          {quizHint && !introOpen && (
            <div className="quiz-hint-bubble absolute bottom-[calc(100%+12px)] left-0 w-[248px] rounded-2xl p-3.5"
              style={{ background: 'rgba(20,28,48,0.96)', border: '1px solid rgba(143,184,239,0.45)', boxShadow: '0 0 30px rgba(111,165,230,0.25)' }}>
              <div className="flex items-start justify-between gap-2">
                <div className="text-[13px] font-semibold" style={{ color: '#a8c8f0' }}>✦ 不知道该找谁？</div>
                <button onClick={dismissQuizHint} className="shrink-0 text-[15px] leading-none text-gray-500 hover:text-gray-300">✕</button>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-gray-300">
                点下方的「<span style={{ color: '#8fb8ef' }}>此刻</span>」，回答三个小问题，就能立刻找到此刻最懂你的星灵。
              </p>
              <div className="absolute -bottom-1.5 left-7 h-3 w-3 rotate-45" style={{ background: 'rgba(20,28,48,0.96)', borderRight: '1px solid rgba(143,184,239,0.45)', borderBottom: '1px solid rgba(143,184,239,0.45)' }} />
            </div>
          )}
          <div className="glass flex items-center gap-1 rounded-2xl p-1.5">
            <DockBtn icon={<QuizIcon />} label="此刻" highlight onClick={() => { dismissQuizHint(); setQuizOpen(true); }} />
            <span className="h-5 w-px bg-white/10" />
            <DockBtn icon={<BottleIcon />} label="漂流瓶" onClick={() => setBottleOpen(true)} />
            <span className="h-5 w-px bg-white/10" />
            <DockBtn icon={<SpiritIcon />} label="星灵" onClick={() => setIntroOpen(true)} />
          </div>
        </div>
      </div>

      {/* 我的星球 */}
      {myStarOpen && <MyStarPanel star={star} onClose={() => setMyStarOpen(false)} />}

      {/* 漂流瓶 */}
      {bottleOpen && <BottlePanel onClose={() => setBottleOpen(false)} onBottleReceived={handleBottleReceived} />}

      {/* 此刻该找谁 · 测评 */}
      {quizOpen && (
        <MoodQuizSheet
          onClose={() => setQuizOpen(false)}
          onPick={(domain) => { setQuizOpen(false); setChatDomain(domain); }}
        />
      )}

      {/* 四星灵引导 */}
      {introOpen && <SpiritIntro star={star} onDone={closeIntro} />}

      {/* 单星灵对话浮层 */}
      {chatDomain && (
        <SpiritChatSheet
          domain={chatDomain}
          onClose={() => setChatDomain(null)}
          onImprint={handleImprint}
          onOpenAbility={() => { setChatDomain(null); setAbilityDomain(chatDomain); }}
        />
      )}

      {/* 星灵能力面板 */}
      {abilityDomain && (
        <SpiritAbilityPanel
          domain={abilityDomain}
          onClose={() => setAbilityDomain(null)}
          onChanged={() => setSummary(galaxySummary())}
        />
      )}
    </div>
  );
}

function DockBtn({ icon, label, onClick, highlight }) {
  return (
    <button
      onClick={onClick}
      className="group flex min-w-[56px] flex-col items-center gap-1 rounded-xl px-3 py-1.5 transition-all duration-200 active:scale-95"
      style={highlight ? { color: '#8fb8ef', background: 'rgba(111,165,230,0.08)' } : undefined}
    >
      <span className="transition-transform duration-200 group-hover:-translate-y-0.5" style={highlight ? { color: '#8fb8ef' } : { color: '#9ca3af' }}>{icon}</span>
      <span className="text-[10px] tracking-wide" style={highlight ? { color: '#8fb8ef' } : undefined}>{label}</span>
    </button>
  );
}

function QuizIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function BottleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 6px rgba(111,180,255,0.8))' }}>
      <path d="M9 3h6M10 3v5l-2.5 4v7a1 1 0 001 1h7a1 1 0 001-1v-7L14 8V3" />
      <path d="M9 3h6" />
    </svg>
  );
}

function SpiritIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 1.5l2.6 7.9 7.9 2.6-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z" />
    </svg>
  );
}
