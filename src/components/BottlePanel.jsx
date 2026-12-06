import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  loadBottles,
  sendBottle,
  fishBottle,
  replyBottle,
  BOTTLE_EMOTIONS,
  emotionById,
  driftLightYears,
} from '../logic/bottleStore.js';
import { DOMAINS, EMOTION_DOMAIN } from '../logic/galaxy.js';
import { addStar } from '../logic/galaxyStore.js';
import { fetchHotTopics, searchZhihuDiscussions, zhihuDirectAnswer } from '../logic/zhihuClient.js';
import { checkAIReplies, generateBottleReply, generateStarEcho } from '../logic/bottleAi.js';
import { primeAudio, playBottleThrow, playBottleCatch } from '../logic/sound.js';

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h / 4294967295;
}

function fmt(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 轨迹上限：发出 25 + 收到 25，超出的自动取代最早（slice 天然 FIFO）
const TRAIL_LIMIT = 25;

// =============================================================
// 漂流瓶面板（A+B）：投瓶 / 打捞 / 可折叠记录 / 双向可视轨迹 / 星系联动反馈。
// =============================================================
export default function BottlePanel({ onClose, onBottleReceived }) {
  const [bottles, setBottles] = useState(() => loadBottles());
  const [mode, setMode] = useState('main'); // main | write | sending | fishing | opened
  const [tab, setTab] = useState('received'); // received | sent
  const [recordOpen, setRecordOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [emotion, setEmotion] = useState('encourage');
  const [opened, setOpened] = useState(null);
  const [toast, setToast] = useState('');
  const [flyKey, setFlyKey] = useState(0);
  const [revealed, setRevealed] = useState(0);
  const [echo, setEcho] = useState(null);
  const [echoLoading, setEchoLoading] = useState(false);
  const [discussions, setDiscussions] = useState([]);
  const [discussionLoading, setDiscussionLoading] = useState(false);
  const [showAllDiscussions, setShowAllDiscussions] = useState(false);
  const [expandedBottle, setExpandedBottle] = useState(false);
  const [zhidaAnswer, setZhidaAnswer] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [thought, setThought] = useState('');
  const [starReply, setStarReply] = useState(null);
  const canvasRef = useRef(null);
  const emo = emotionById(emotion);

  const skyDust = useMemo(
    () =>
      Array.from({ length: 70 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() * 1.3 + 0.3,
        tw: Math.random() * 6,
        sp: Math.random() * 0.02 + 0.008,
      })),
    []
  );

  // 星空背景 + 双向漂流轨迹
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w === 0 || h === 0) return;
      const t = performance.now() / 1000;
      ctx.clearRect(0, 0, w, h);

      // 深空
      const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
      bg.addColorStop(0, 'rgba(12,16,36,1)');
      bg.addColorStop(1, 'rgba(4,5,12,1)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 星尘
      for (const d of skyDust) {
        d.tw += d.sp;
        const a = 0.25 + Math.abs(Math.sin(d.tw)) * 0.5;
        ctx.beginPath();
        ctx.arc(d.x * w, d.y * h, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(205,220,255,${a})`;
        ctx.fill();
      }

      const sx = w / 2, sy = h * 0.85; // 投瓶口

      // 发出瓶子的轨迹（从投瓶口向外远去）
      for (const b of bottles.sent.slice(0, TRAIL_LIMIT)) {
        const e = emotionById(b.emotion);
        const seed = hashStr(b.id);
        const ang = (seed - 0.5) * 1.4;
        const ex = w / 2 + Math.sin(ang) * w * 0.55;
        const ey = h * 0.06;
        const mx = (sx + ex) / 2 + Math.cos(ang) * 100;
        const my = (sy + ey) / 2;
        // 完整轨迹线
        const grad = ctx.createLinearGradient(sx, sy, ex, ey);
        grad.addColorStop(0, `rgba(${e.rgb},0)`);
        grad.addColorStop(1, `rgba(${e.rgb},0.6)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();
        // 瓶子光点（沿轨迹向外，随光年远去）
        const dist = Math.min(1, driftLightYears(b) / 3);
        const px = sx + (ex - sx) * dist;
        const py = sy + (ey - sy) * dist;
        const floatY = Math.sin(t * 2 + seed * 6.28) * 5;
        drawBottle(ctx, px, py + floatY, e.rgb);
      }

      // 收到瓶子的轨迹（从远处向投瓶口，方向相反）
      for (const b of bottles.received.slice(0, TRAIL_LIMIT)) {
        const e = emotionById(b.emotion);
        const seed = hashStr(b.id);
        const ang = (seed - 0.5) * 1.4;
        const ex = w / 2 + Math.sin(ang) * w * 0.55;
        const ey = h * 0.06;
        const mx = (sx + ex) / 2 + Math.cos(ang) * 100;
        const my = (sy + ey) / 2;
        // 轨迹线（从远处到投瓶口）
        const grad = ctx.createLinearGradient(ex, ey, sx, sy);
        grad.addColorStop(0, `rgba(${e.rgb},0.6)`);
        grad.addColorStop(1, `rgba(${e.rgb},0)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.quadraticCurveTo(mx, my, sx, sy);
        ctx.stroke();
        // 瓶子光点（落在投瓶口附近，表示已漂来）
        const floatY = Math.sin(t * 2 + seed * 6.28 + 2) * 5;
        drawBottle(ctx, sx + (seed - 0.5) * 24, sy - 8 + floatY, e.rgb);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [bottles.sent, bottles.received, skyDust]);

  // 定时检查回信：到期后由星灵 API 生成真正回信
  useEffect(() => {
    let running = false;
    let alive = true;
    const check = async () => {
      if (running) return;
      running = true;
      try {
        const replies = await checkAIReplies();
        if (!alive || replies.length === 0) return;
        setBottles(loadBottles());
        setToast(`你的瓶子被远方的人捞到啦，星灵带来 ${replies.length} 封回信 ✦`);
        setTimeout(() => setToast(''), 3500);
      } finally {
        running = false;
      }
    };
    check();
    const timer = setInterval(check, 5000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  // 打开瓶子时文字逐字浮现（仪式感）
  useEffect(() => {
    if (mode !== 'opened' || !opened) return;
    setRevealed(0);
    const timer = setInterval(() => {
      setRevealed((r) => {
        if (r >= opened.text.length) { clearInterval(timer); return r; }
        return r + 1;
      });
    }, 55);
    return () => clearInterval(timer);
  }, [mode, opened]);

  const handleBack = () => {
    if (mode !== 'main') setMode('main');
    else onClose();
  };

  // 投瓶：先找知乎相关讨论，瓶子带着讨论一起入海，随后即时生成「星空回响」
  const doSend = async () => {
    const text = draft.trim();
    if (!text || echoLoading) return;
    playBottleThrow();
    setMode('sending');
    setFlyKey((k) => k + 1);
    setEcho(null);
    setEchoLoading(true);
    setDiscussionLoading(true);
    setShowAllDiscussions(false);
    setZhidaAnswer('');
    setToast('你的瓶子正漂向星空… ✦');

    // 知乎讨论 + 直答并行：星灵回信之外，再带来知乎上的真实视角
    let disc = [];
    let ans = '';
    try {
      [disc, ans] = await Promise.all([
        searchZhihuDiscussions(text, 3).catch(() => []),
        zhihuDirectAnswer(`请结合知乎上的真实讨论，回应这句话并给出有参考价值的看法：${text}`).catch(() => ''),
      ]);
    } catch {}
    setDiscussions(disc);
    if (ans) setZhidaAnswer(ans);
    setDiscussionLoading(false);

    sendBottle({ text, emotion, type: 'normal', discussions: disc });
    setBottles(loadBottles());

    let reply = null;
    try {
      reply = await generateStarEcho({ text, emotion, discussions: disc });
    } catch {}
    setEcho(reply ? { ...reply, discussions: disc } : null);
    setEchoLoading(false);
    setToast('你的瓶子被星空听见了，有回响传来 ✦');
    setTimeout(() => setToast(''), 2600);
    setTimeout(() => { setDraft(''); setMode('echo'); }, 600);
  };

  // 打捞：有概率捞到「热搜话题瓶」，附上知乎热榜与相关讨论
  const doFish = async () => {
    primeAudio(); // 点击当下唤醒音频，捞到时才能出声
    setMode('fishing');
    let topic = null;
    let disc = [];
    if (Math.random() < 0.35) {
      try {
        const topics = await fetchHotTopics();
        topic = topics[Math.floor(Math.random() * topics.length)] || null;
      } catch {}
      if (topic) {
        try {
          disc = await searchZhihuDiscussions(topic.title, 3);
        } catch {}
      }
    }
    setTimeout(() => {
      playBottleCatch(); // 捞到瓶子的清脆叮咚
      const b = fishBottle(undefined, topic);
      setExpandedBottle(false);
      setOpened({ ...b, discussions: disc });
      setBottles(loadBottles());
      setThought('');
      setStarReply(null);
      setMode('opened');
      onBottleReceived?.(b.emotion); // 星系联动
    }, 1300);
  };

  // 回应：所有回信改走星灵 API；热搜话题瓶可写下自己的想法再回应
  const doReply = async () => {
    if (!opened || replyLoading) return;
    const isHot = opened.type === 'hot';
    const replyText = isHot && thought.trim() ? thought.trim() : '我也一样。谢谢你，陌生人。';
    setReplyLoading(true);
    setToast('星灵正在替你回信… ✦');

    const reply = await generateBottleReply({
      text: opened.text,
      emotion: opened.emotion,
      discussions: opened.discussions || [],
      topic: opened.topic,
      userThought: isHot ? replyText : '',
    });

    replyBottle(opened.id, replyText);
    const linked = EMOTION_DOMAIN[opened.emotion] || 'Mind';
    addStar({
      name: opened.text.slice(0, 8) + (opened.text.length > 8 ? '…' : ''),
      domain: linked,
      origin: opened.text,
      emotion: opened.emotion,
    });
    setBottles(loadBottles());
    setStarReply(reply);
    setReplyLoading(false);
    setToast('你们产生了共鸣，一颗新的恒星长进了你的星空 ✦');
    setTimeout(() => setToast(''), 3200);
  };

  const doKeep = () => { setOpened(null); setMode('main'); };

  return (
    <div className="fixed inset-0 z-[64] bg-void">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* 顶部 */}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-[max(16px,env(safe-area-inset-top))]">
        <button onClick={handleBack} className="btn-ghost rounded-full px-3.5 py-1.5 text-[13px]">← 返回</button>
        <span className="text-[14px] font-semibold text-gray-100" style={{ textShadow: '0 0 14px rgba(111,180,255,0.5)' }}>漂流瓶</span>
        <span className="w-[64px]" />
      </div>

      {/* 主界面 */}
      {mode === 'main' && (
        <>
          {/* 投瓶 / 打捞按钮 */}
          <div className="absolute inset-x-0 top-[14%] z-10 flex flex-col items-center px-6">
            <h2 className="mb-5 text-[20px] font-extrabold text-gray-100" style={{ textShadow: '0 0 20px rgba(111,180,255,0.4)' }}>把心事装进瓶子，漂向另一片星空</h2>
            <div className="flex gap-3">
              <button
                onClick={() => setMode('write')}
                className="btn-primary rounded-2xl px-7 py-3 text-[15px] font-bold"
                style={{ color: '#f2f6ff', borderColor: 'rgba(111,180,255,0.55)', background: 'linear-gradient(180deg, rgba(111,180,255,0.26), rgba(111,180,255,0.14))', boxShadow: '0 0 28px rgba(111,180,255,0.25)' }}
              >
                投一只瓶子
              </button>
              <button
                onClick={doFish}
                className="btn-primary rounded-2xl px-7 py-3 text-[15px] font-bold"
                style={{ color: '#f2f6ff', borderColor: 'rgba(181,139,255,0.55)', background: 'linear-gradient(180deg, rgba(181,139,255,0.26), rgba(181,139,255,0.14))', boxShadow: '0 0 28px rgba(181,139,255,0.25)' }}
              >
                打捞一只
              </button>
            </div>
          </div>

          {/* 可折叠记录面板 */}
          <div className="absolute inset-x-0 bottom-0 z-10 px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            <div className="mx-auto max-w-[520px]">
              {recordOpen && (
                <div className="animate-sheet-up mb-2 flex flex-col overflow-hidden rounded-3xl" style={{ background: 'rgba(8,11,24,0.88)', border: '1px solid rgba(255,255,255,0.1)', height: '42vh' }}>
                  <div className="flex shrink-0 gap-1 p-2">
                    <TabBtn active={tab === 'received'} onClick={() => setTab('received')}>收到的 {bottles.received.length}</TabBtn>
                    <TabBtn active={tab === 'sent'} onClick={() => setTab('sent')}>发出的 {bottles.sent.length}</TabBtn>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
                    {tab === 'received'
                      ? (bottles.received.length === 0 ? <Empty text="还没有收到瓶子，去打捞一只吧。" /> : bottles.received.map((b) => {
                      const e = emotionById(b.emotion);
                      return (
                        <div key={b.id} className="mb-2 rounded-2xl px-3 py-2.5" style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.03)' }}>
                          <div className="mb-0.5 flex items-center justify-between">
                            <span className="text-[10px]" style={{ color: e.hex }}>
                              {b.type === 'hot' ? '热搜话题瓶' : b.isReply ? '星灵回信' : `${e.label}的瓶子`}
                              {b.source === 'ai' && ' · AI'}
                            </span>
                            <span className="text-[10px] text-gray-500">漂流 {b.drift} 光年{b.replied ? ' · 已回应' : ''}</span>
                          </div>
                          <p className="text-[13px] leading-snug text-gray-200">“{b.text}”</p>
                        </div>
                      );
                      }))
                      : (bottles.sent.length === 0 ? <Empty text="还没有发出过瓶子，写一句话投出去吧。" /> : bottles.sent.map((b) => {
                      const e = emotionById(b.emotion);
                      return (
                        <div key={b.id} className="mb-2 rounded-2xl px-3 py-2.5" style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.03)' }}>
                          <div className="mb-0.5 flex items-center justify-between">
                            <span className="text-[10px]" style={{ color: e.hex }}>{e.label}的瓶子{b.topic ? ' · 热搜' : ''}</span>
                            <span className="text-[10px] text-gray-500">已漂 {driftLightYears(b).toFixed(1)} 光年</span>
                          </div>
                          <p className="text-[13px] leading-snug text-gray-200">“{b.text}”</p>
                        </div>
                      );
                      }))}
                  </div>
                </div>
              )}
              <button onClick={() => setRecordOpen((v) => !v)} className="btn-ghost mx-auto flex items-center gap-2 rounded-full px-4 py-2 text-[12px]">
                <span className="text-[14px] leading-none" style={{ filter: 'drop-shadow(0 0 6px rgba(111,180,255,0.8))' }}>🫙</span>
                {recordOpen ? '收起记录 ▲' : `漂流瓶记录 ${bottles.received.length + bottles.sent.length} ▼`}
              </button>
            </div>
          </div>
        </>
      )}

      {/* 写瓶子 */}
      {mode === 'write' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6">
          <div className="glass-deep mb-6 w-full max-w-[420px] rounded-3xl p-5" style={{ boxShadow: `0 0 50px ${emo.hex}33` }}>
            <div className="mb-4 text-center">
              <BottleGlyph color={emo.hex} size={44} className="bottle-float" />
              <div className="mt-2 text-[11px] tracking-widest text-gray-400">你的瓶子 · {emo.label}</div>
            </div>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 200))}
              placeholder="写一句话，装进瓶子里…"
              rows={3}
              className="mb-3 w-full resize-none rounded-xl bg-black/20 px-3 py-2.5 text-[14px] text-gray-100 placeholder:text-gray-500 focus:outline-none"
              style={{ border: '1px solid rgba(255,255,255,0.12)' }}
            />
            <div className="mb-5 flex flex-wrap justify-center gap-2">
              {BOTTLE_EMOTIONS.map((e) => (
                <button
                  key={e.id}
                  onClick={() => setEmotion(e.id)}
                  className="rounded-full px-3 py-1.5 text-[12px] transition active:scale-95"
                  style={{
                    color: e.hex,
                    border: `1px solid ${emotion === e.id ? e.hex : 'rgba(255,255,255,0.15)'}`,
                    background: emotion === e.id ? `${e.hex}22` : 'rgba(255,255,255,0.03)',
                    textShadow: emotion === e.id ? `0 0 8px ${e.hex}88` : 'none',
                  }}
                >
                  {e.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={handleBack} className="glass flex-1 rounded-2xl py-3 text-[14px] text-gray-400">取消</button>
              <button
                onClick={doSend}
                disabled={!draft.trim()}
                className="flex-[1.4] rounded-2xl py-3 text-[14px] font-bold text-gray-100 transition active:scale-95 disabled:opacity-40"
                style={{ border: `1px solid ${emo.hex}66`, background: `${emo.hex}22`, boxShadow: `0 0 22px ${emo.hex}33` }}
              >
                投出去 ✦
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 投瓶飞出 */}
      {mode === 'sending' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center">
          <div key={flyKey} className="bottle-fly-out"><BottleGlyph color={emo.hex} size={56} /></div>
        </div>
      )}

      {/* 星空回响：你的瓶子被星灵听见，带来回信与知乎讨论 */}
      {mode === 'echo' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-start overflow-y-auto px-6 py-14">
          <div className="glass-deep w-full max-w-[440px] rounded-3xl p-5">
            <div className="text-center text-[13px] font-bold tracking-[0.22em] text-blue-200" style={{ textShadow: '0 0 14px rgba(111,180,255,0.6)' }}>✦ 星空回响 ✦</div>
            <p className="mt-1 text-center text-[11px] text-gray-500">你投出的瓶子，有了回声</p>

            {echoLoading ? (
              <div className="py-10 text-center">
                <BottleGlyph color="#8fd0ff" size={40} className="bottle-float mx-auto" />
                <p className="mt-3 animate-pulse text-[12px] text-gray-400">星灵正在拆开你的瓶子…</p>
              </div>
            ) : (
              <>
                {echo && (
                  <div className="mt-5 rounded-2xl p-4" style={{ background: 'rgba(111,180,255,0.07)', border: '1px solid rgba(111,180,255,0.2)' }}>
                    <div className="mb-2 text-[11px] font-semibold" style={{ color: DOMAINS[echo.spirit]?.hex || '#8fd0ff' }}>
                      ✦ 来自「{DOMAINS[echo.spirit]?.label || '星灵'}」的回信
                      {echo.source === 'fallback' ? ' · 温柔兜底' : ''}
                    </div>
                    <p className="text-[14px] leading-relaxed text-gray-100">{echo.text}</p>
                  </div>
                )}
                {zhidaAnswer && (
                  <div className="mt-5 rounded-2xl p-4" style={{ background: 'rgba(255,196,107,0.06)', border: '1px solid rgba(255,196,107,0.18)' }}>
                    <div className="mb-2 text-[11px] font-semibold" style={{ color: '#ffc46b' }}>
                      ◈ 知乎直答 · 另一种看法
                    </div>
                    <p className="text-[13px] leading-relaxed text-gray-200">{zhidaAnswer}</p>
                  </div>
                )}
                {discussions.length > 0 && (
                  <div className="mt-5">
                    <div className="mb-2 text-[11px] font-semibold text-gray-400">知乎上，也有人正在聊这件事</div>
                    {(showAllDiscussions ? discussions : discussions.slice(0, 1)).map((d) => (
                      <div key={d.id} className="mb-2 rounded-xl px-3 py-2.5" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                        <div className="text-[12px] font-medium text-blue-200">{d.question}</div>
                        <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{d.excerpt}</p>
                        <div className="mt-1 text-[10px] text-gray-600">{d.author} · {d.votes || 0} 赞同</div>
                      </div>
                    ))}
                    {discussions.length > 1 && (
                      <button
                        onClick={() => setShowAllDiscussions((v) => !v)}
                        className="mt-1 w-full rounded-xl py-2 text-center text-[11px] font-medium transition active:scale-95"
                        style={{ background: 'rgba(111,180,255,0.08)', border: '1px solid rgba(111,180,255,0.18)', color: '#8fc4ff' }}
                      >
                        {showAllDiscussions ? '收起' : `显示更多知乎和你同频的人（还有 ${discussions.length - 1} 条）`}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}

            <button
              onClick={() => { setMode('main'); setEcho(null); }}
              disabled={echoLoading}
              className="btn-primary mt-5 w-full rounded-2xl py-3 text-[14px] font-bold disabled:opacity-40"
            >
              收下这份回响
            </button>
          </div>
        </div>
      )}

      {/* 打捞飞入 */}
      {mode === 'fishing' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center">
          <div className="bottle-fly-in"><BottleGlyph color="#8fd0ff" size={56} /></div>
        </div>
      )}

      {/* 打开收到的瓶子 */}
      {mode === 'opened' && opened && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-start overflow-y-auto px-6 py-14">
          {(() => {
            const e = emotionById(opened.emotion);
            const linked = EMOTION_DOMAIN[opened.emotion] || 'Mind';
            const domain = DOMAINS[linked];
            const isHot = opened.type === 'hot';
            return (
              <div className="glass-deep w-full max-w-[400px] rounded-3xl p-5 text-center" style={{ boxShadow: `0 0 60px ${e.hex}33` }}>
                <div className="relative mx-auto w-fit">
                  <BottleGlyph color={e.hex} size={48} className="bottle-float" />
                  <span className="pointer-events-none absolute inset-0 m-auto h-14 w-14 rounded-full" style={{ animation: 'pulse-ring 1.8s ease-out infinite', border: `1px solid ${domain.hex}` }} />
                </div>
                <div className="mt-3 text-[11px] tracking-widest" style={{ color: e.hex }}>
                  ✦ {isHot ? '一只热搜话题瓶' : `一只 ${e.label} 的瓶子`} ✦
                </div>
                <p className="my-3 text-[15px] leading-relaxed text-gray-100">“{opened.text.slice(0, revealed)}{revealed < opened.text.length ? '▍' : ''}”</p>
                <div className="mb-2 text-[11px] text-gray-500">来自远方 · 漂流了 {opened.drift} 光年</div>

                {isHot && opened.topic && (
                  <div className="mb-3 rounded-2xl px-3 py-2.5 text-left" style={{ background: 'rgba(255,196,107,0.07)', border: '1px solid rgba(255,196,107,0.25)' }}>
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold" style={{ color: '#ffc46b' }}>
                      <span className="rounded px-1.5 py-0.5" style={{ background: 'rgba(255,196,107,0.18)' }}>知乎热榜</span>
                      {opened.topic.heat && <span className="font-normal text-gray-500">{opened.topic.heat}</span>}
                    </div>
                    <div className="text-[12px] font-medium leading-snug text-gray-100">{opened.topic.title}</div>
                    {opened.topic.summary && <p className="mt-1 text-[11px] leading-relaxed text-gray-400">{opened.topic.summary}</p>}
                  </div>
                )}

                {opened.discussions?.length > 0 && (
                  <div className="mb-3 text-left">
                    <div className="mb-1.5 text-[11px] font-semibold text-gray-400">知乎上，大家怎么看</div>
                    {(expandedBottle ? opened.discussions : opened.discussions.slice(0, 1)).map((d) => (
                      <div key={d.id} className="mb-1.5 rounded-xl px-3 py-2" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                        <div className="text-[11px] font-medium text-blue-200">{d.question}</div>
                        <p className="mt-0.5 text-[10px] leading-snug text-gray-500">{d.excerpt}</p>
                      </div>
                    ))}
                    {opened.discussions.length > 1 && (
                      <button
                        onClick={() => setExpandedBottle((v) => !v)}
                        className="mt-1 w-full rounded-xl py-1.5 text-center text-[11px] font-medium transition active:scale-95"
                        style={{ background: 'rgba(111,180,255,0.08)', border: '1px solid rgba(111,180,255,0.18)', color: '#8fc4ff' }}
                      >
                        {expandedBottle ? '收起' : `显示更多知乎和你同频的人（还有 ${opened.discussions.length - 1} 条）`}
                      </button>
                    )}
                  </div>
                )}

                <div className="mb-1 text-[11px] font-semibold" style={{ color: domain.hex, textShadow: `0 0 8px ${domain.hex}88` }}>
                  ✦ 点亮了「{domain.label}」星域
                </div>
                <div className="mb-3 text-[10px] text-gray-500">{weatherHint(opened.emotion)}</div>

                {starReply && (
                  <div className="mb-3 rounded-2xl px-3 py-2.5 text-left" style={{ background: `${domain.hex}12`, border: `1px solid ${domain.hex}44` }}>
                    <div className="mb-1 text-[10px] font-semibold" style={{ color: domain.hex }}>✦ 星灵的回信</div>
                    <p className="text-[12px] leading-relaxed text-gray-200">{starReply.text}</p>
                  </div>
                )}

                {isHot && !starReply && (
                  <textarea
                    value={thought}
                    onChange={(ev) => setThought(ev.target.value.slice(0, 200))}
                    placeholder="写下你对这个热搜的想法，投进瓶子…"
                    rows={2}
                    className="mb-3 w-full resize-none rounded-xl bg-black/20 px-3 py-2 text-[12px] text-gray-100 placeholder:text-gray-500 focus:outline-none"
                    style={{ border: '1px solid rgba(255,255,255,0.12)' }}
                  />
                )}

                <div className="flex gap-2">
                  <button onClick={doKeep} className="glass flex-1 rounded-2xl py-2.5 text-[13px] text-gray-300">收下</button>
                  <button
                    onClick={doReply}
                    disabled={replyLoading || !!starReply}
                    className="flex-[1.4] rounded-2xl py-2.5 text-[13px] font-bold text-gray-100 transition active:scale-95 disabled:opacity-50"
                    style={{ border: `1px solid ${e.hex}66`, background: `${e.hex}22`, boxShadow: `0 0 20px ${e.hex}33` }}
                  >
                    {replyLoading ? '星灵回信中…' : starReply ? '已回应 ✦' : isHot ? '投出我的想法 ✦' : '我也一样'}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* toast */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-24 z-20 flex justify-center px-4">
          <div className="glass animate-fade-up max-w-[88%] rounded-2xl px-4 py-2.5 text-center text-[13px] text-gray-100">{toast}</div>
        </div>
      )}
    </div>
  );
}

function weatherHint(emotion) {
  if (['happy', 'encourage'].includes(emotion)) return '你的星空，跟着晴朗了一点 ☀';
  return '你的星空，飘来了一朵云 ☁';
}

function drawBottle(ctx, x, y, rgb) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, 12);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, `rgba(${rgb},0.95)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

function TabBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className="flex-1 rounded-xl py-2 text-[12px] font-semibold transition"
      style={{
        color: active ? '#fff' : '#9ca3af',
        background: active ? 'rgba(111,180,255,0.16)' : 'transparent',
        border: active ? '1px solid rgba(111,180,255,0.35)' : '1px solid transparent',
      }}
    >
      {children}
    </button>
  );
}

function Empty({ text }) {
  return <p className="px-3 py-8 text-center text-[12px] text-gray-500">{text}</p>;
}

function BottleGlyph({ color = '#6fb4ff', size = 44, className = '', delay = '0s' }) {
  const h = size * 1.5;
  return (
    <svg
      width={size}
      height={h}
      viewBox="0 0 40 60"
      fill="none"
      className={className}
      style={{ animationDelay: delay, filter: `drop-shadow(0 0 10px ${color}aa)` }}
    >
      <rect x="16" y="0" width="8" height="6" rx="2" fill={color} />
      <rect x="14" y="6" width="12" height="16" rx="2" fill="rgba(255,255,255,0.10)" stroke={color} strokeWidth="1.4" />
      <rect x="10" y="24" width="20" height="30" rx="8" fill="rgba(255,255,255,0.08)" stroke={color} strokeWidth="1.4" />
      <circle cx="20" cy="37" r="4" fill={color} style={{ filter: 'blur(1px)' }} />
    </svg>
  );
}
