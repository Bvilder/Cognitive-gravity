import React, { useState, useRef, useEffect, useCallback } from 'react';
import { SPIRITS, summonLine } from '../logic/spirits.js';
import { respondTo } from '../logic/companion.js';
import { loadMemory, recordTurn } from '../logic/memory.js';
import { loadSpirits, tierOf } from '../logic/spiritStore.js';
import { loadChat, appendChat, clearChat } from '../logic/chatStore.js';
import StorySheet from './StorySheet.jsx';

// 能力解锁门槛：关系值 bond 达到该值即解锁该星灵的专属能力
const ABILITY_UNLOCK_BOND = 25;
const ABILITY_LABEL = {
  Mind: '心情日志',
  Spirit: '关系星图',
  Vocation: '目标与习惯',
  Body: '慢下来',
};

// =============================================================
// 单星灵对话浮层（星系为主时的对话入口）
// 只与指定星灵对话；每次发言点亮它自己的星域、涨它自己的关系值，
// 并把 imprint 结果回调给主界面做实时涟漪/刷新。
// 关系值达到「熟络」后解锁该星灵的专属能力（onOpenAbility）。
// props: domain, onClose, onImprint(imp), onOpenAbility()
// =============================================================
export default function SpiritChatSheet({ domain, onClose, onImprint, onOpenAbility }) {
  const sp = SPIRITS[domain] || SPIRITS.Mind;
  // 从持久化 store 恢复对话；第一次打开才用开场白，并立刻存下来
  const [messages, setMessages] = useState(() => {
    const saved = loadChat(domain);
    if (saved.length) return saved;
    const hello = [{ role: 'ai', text: summonLine(domain), at: Date.now() }];
    appendChat(domain, hello[0]);
    return hello;
  });
  const [input, setInput] = useState('');
  const [quicks, setQuicks] = useState([]);
  const [typing, setTyping] = useState(false);
  const [bond, setBond] = useState(() => loadSpirits().spirits[domain]?.bond || 0);
  const [growthHints, setGrowthHints] = useState([]);
  const [storyOpen, setStoryOpen] = useState(false);
  const [unlockShow, setUnlockShow] = useState(false); // 专属能力解锁动效
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, typing]);

  const send = useCallback(
    async (text) => {
      const t = (text ?? input).trim();
      if (!t || typing) return;
      setInput('');
      setQuicks([]);
      const meMsg = { role: 'me', text: t, at: Date.now() };
      setMessages((m) => [...m, meMsg]);
      appendChat(domain, meMsg);

      setTyping(true);
      // 把当前对话历史传给 AI，让它记得前面说过什么（降级到本地模板时会被忽略）
      const ctxHistory = messages.map((m) => ({ role: m.role === 'me' ? 'me' : 'ai', text: m.text }));
      const res = await respondTo(domain, t, {
        name: loadMemory().companionName,
        bond: bond,
        history: ctxHistory,
      });
      setTyping(false);

      recordTurn({ text: t, emotion: res.emotion });
      const aiMsg = { role: 'ai', text: res.text, at: Date.now() };
      setMessages((m) => [...m, aiMsg]);
      appendChat(domain, aiMsg);
      setQuicks(res.followups || []);
      const newBond = loadSpirits().spirits[domain]?.bond || 0;
      // 关系值首次跨过解锁门槛 → 播放一次性「能力已解锁」动效
      if (bond < ABILITY_UNLOCK_BOND && newBond >= ABILITY_UNLOCK_BOND) {
        setUnlockShow(true);
        setTimeout(() => setUnlockShow(false), 3400);
      }
      setBond(newBond);
      setGrowthHints(res.growthHints || []);
      onImprint?.(res.imprint);
    },
    [input, typing, domain, onImprint, messages, bond]
  );

  const tier = tierOf(bond);
  const abilityUnlocked = bond >= ABILITY_UNLOCK_BOND;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div
        className="animate-sheet-up relative flex h-[80vh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-3xl sm:h-[74vh] sm:animate-pop-scale sm:rounded-3xl"
        style={{
          background: 'rgba(10,14,28,0.86)',
          border: `1px solid ${sp.hex}44`,
          boxShadow: `0 0 70px ${sp.hex}26`,
          backdropFilter: 'blur(22px)',
        }}
      >
        {/* 头部：星灵身份 */}
        <div className="panel-head-glow shrink-0 px-4 py-3.5" style={{ borderBottom: `1px solid ${sp.hex}22`, ['--head-glow']: `${sp.hex}26` }}>
          <div className="relative flex items-center gap-3">
            <span className="relative flex h-11 w-11 items-center justify-center">
              <span className="orb-ring absolute -inset-1.5 rounded-full" style={{ border: `1px solid ${sp.hex}44` }} />
              <span
                className="relative flex h-11 w-11 items-center justify-center rounded-full text-[17px] font-bold"
                style={{ color: '#0b0e1c', background: `radial-gradient(circle at 40% 35%, #fff, ${sp.hex})`, boxShadow: `0 0 18px ${sp.hex}cc` }}
              >
                {sp.name}
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-bold" style={{ color: sp.hex, textShadow: `0 0 12px ${sp.hex}66` }}>{sp.title}</div>
              <div className="truncate text-[11px] text-gray-400">{sp.trait} · 关系「{tier.name}」</div>
            </div>
            {messages.length > 1 && (
              <button
                onClick={() => {
                  clearChat(domain);
                  const hello = [{ role: 'ai', text: summonLine(domain), at: Date.now() }];
                  appendChat(domain, hello[0]);
                  setMessages(hello);
                  setQuicks([]);
                  setGrowthHints([]);
                }}
                className="btn-ghost rounded-full px-2.5 py-1.5 text-[12px]"
                style={{ borderColor: `${sp.hex}44`, color: '#9aa4bd' }}
                title="清空当前对话，重新开始"
              >
                重聊
              </button>
            )}
            <button
              onClick={() => setStoryOpen(true)}
              className="btn-ghost flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px]"
              style={{ borderColor: `${sp.hex}55`, color: sp.hex }}
              title={`读${sp.name}的故事`}
            >
              <span className="text-[14px]">📖</span>故事
            </button>
            <button
              onClick={onClose}
              className="btn-ghost rounded-full px-3 py-1.5 text-[13px]"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 能力解锁：关系值达到「熟络」后解锁专属能力 */}
        <div className="shrink-0 px-4 py-2.5" style={{ borderBottom: `1px solid ${sp.hex}22` }}>
          {abilityUnlocked ? (
            <button
              onClick={onOpenAbility}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition active:scale-[0.99]"
              style={{ border: `1px solid ${sp.hex}55`, background: `${sp.hex}18` }}
            >
              <span className="flex items-center gap-2">
                <span className="text-[14px]">✨</span>
                <span className="text-[13px] font-semibold" style={{ color: sp.hex }}>{ABILITY_LABEL[domain]}</span>
              </span>
              <span className="text-[12px] text-gray-300">已解锁 · 查看 →</span>
            </button>
          ) : (
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-gray-400">
                <span>🔒 专属能力：{ABILITY_LABEL[domain]}</span>
                <span>{bond}/{ABILITY_UNLOCK_BOND}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, (bond / ABILITY_UNLOCK_BOND) * 100)}%`, background: sp.hex }} />
              </div>
              <p className="mt-1 text-[10px] text-gray-500">多和它聊聊，熟悉之后它会愿意为你做这件事。</p>
            </div>
          )}
        </div>

        {/* 消息区 */}
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <div className="flex flex-col gap-2.5">
            {messages.map((m, i) =>
              m.role === 'me' ? (
                <div key={i} className="flex justify-end">
                  <div
                    className="max-w-[82%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed"
                    style={{
                      background: `linear-gradient(180deg, ${sp.hex}2e, ${sp.hex}14)`,
                      border: `1px solid ${sp.hex}55`,
                      boxShadow: `0 0 16px ${sp.hex}22, inset 0 1px 0 rgba(255,255,255,0.08)`,
                      color: '#eef1f8',
                    }}
                  >
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex items-start justify-start gap-2">
                  <span
                    className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                    style={{ color: '#0b0e1c', background: `radial-gradient(circle at 40% 35%, #fff, ${sp.hex})`, boxShadow: `0 0 10px ${sp.hex}99` }}
                  >
                    {sp.name}
                  </span>
                  <div
                    className="max-w-[78%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed"
                    style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.07), rgba(255,255,255,0.03))', border: '1px solid rgba(255,255,255,0.1)', color: '#e5e7eb' }}
                  >
                    {m.text}
                  </div>
                </div>
              )
            )}
            {typing && (
              <div className="flex items-start justify-start gap-2">
                <span
                  className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{ color: '#0b0e1c', background: `radial-gradient(circle at 40% 35%, #fff, ${sp.hex})`, boxShadow: `0 0 10px ${sp.hex}99` }}
                >
                  {sp.name}
                </span>
                <div className="rounded-2xl px-4 py-2.5 text-[14px] text-gray-400" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span className="inline-flex gap-1">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: sp.hex }} />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: sp.hex, animationDelay: '0.15s' }} />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: sp.hex, animationDelay: '0.3s' }} />
                  </span>
                </div>
              </div>
            )}
            {growthHints.length > 0 && (
              <div className="flex justify-center">
                <div className="fade-in flex flex-col gap-1.5">
                  {growthHints.map((h, i) => (
                    <div key={i} className="chip" style={{ color: '#d8e2ff', border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.06)', textAlign: 'center' }}>
                      ✦ {h.label}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 快捷回复 */}
        {quicks.length > 0 && (
          <div className="shrink-0 px-4">
            <div className="flex flex-wrap gap-2 pb-2">
              {quicks.map((q, i) => (
                <button
                  key={i}
                  onClick={() => send(q)}
                  className="btn-ghost rounded-full px-3 py-1.5 text-[12px]"
                  style={{ borderColor: `${sp.hex}44`, background: `${sp.hex}14`, color: '#e5e7eb' }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 输入 */}
        <div className="shrink-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="flex items-end gap-2 rounded-2xl p-2" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <textarea
              value={input}
              rows={1}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={`和${sp.title}说说…（Enter 发送，Shift+Enter 换行）`}
              className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[15px] leading-relaxed text-gray-100 placeholder:text-gray-500 focus:outline-none"
              style={{ maxHeight: 120 }}
            />
            <button
              onClick={() => send()}
              disabled={!input.trim() || typing}
              className="btn-primary shrink-0 rounded-xl px-4 py-2 text-[14px] font-semibold"
              style={{ color: '#f2f6ff', borderColor: `${sp.hex}66`, background: `linear-gradient(180deg, ${sp.hex}30, ${sp.hex}18)`, boxShadow: `0 0 18px ${sp.hex}33, inset 0 1px 0 rgba(255,255,255,0.12)` }}
            >
              发送
            </button>
          </div>
        </div>
      </div>

      {/* 专属能力解锁动效：一次性庆祝层 */}
      {unlockShow && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center" onClick={() => setUnlockShow(false)}>
          <div className="ability-unlock-pop absolute inset-0" style={{ background: `radial-gradient(circle at 50% 45%, ${sp.hex}22, rgba(0,0,0,0.55) 70%)` }} />
          <div className="ability-unlock-card relative flex flex-col items-center rounded-3xl px-8 py-7 text-center"
            style={{ background: 'rgba(14,18,34,0.92)', border: `1px solid ${sp.hex}88`, boxShadow: `0 0 60px ${sp.hex}66` }}>
            <div className="ability-unlock-ring absolute h-20 w-20 rounded-full" style={{ border: `1px solid ${sp.hex}` }} />
            <div className="text-[34px] mb-2" style={{ filter: `drop-shadow(0 0 12px ${sp.hex})` }}>✨</div>
            <div className="text-[11px] tracking-[0.3em]" style={{ color: `${sp.hex}cc` }}>专属能力 · 已解锁</div>
            <div className="mt-2 text-[20px] font-bold" style={{ color: sp.hex, textShadow: `0 0 16px ${sp.hex}88` }}>{ABILITY_LABEL[domain]}</div>
            <p className="mt-2 text-[12px] text-gray-400">你和{sp.name}更近了一步，去看看它为你准备了什么</p>
          </div>
        </div>
      )}

      {storyOpen && <StorySheet domain={domain} onClose={() => setStoryOpen(false)} />}
    </div>
  );
}
