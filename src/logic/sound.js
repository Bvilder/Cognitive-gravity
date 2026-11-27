// =============================================================
// sound.js —— 纯 Web Audio API 合成音效（无外部音频文件依赖）
//  · 眠的三个练习：舒缓音色（breathe / relax / unload）
//  · 漂流瓶：投出 whoosh、打捞叮咚
// 所有声音都在用户手势后创建 / 恢复 AudioContext，失败时静默降级。
// =============================================================

let ctx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** 在用户手势里提前唤醒音频上下文（练习组件挂载时调用）。 */
export function primeAudio() {
  getCtx();
}

/**
 * 单个柔和音：正弦/三角波 + 缓入缓出包络，可选频率滑移与延时。
 */
function tone(ac, { freq, to = null, type = 'sine', dur = 0.6, vol = 0.05, attack = 0.03, delay = 0 }) {
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to && to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/**
 * 眠的舒缓音效。kind:
 *  - breathe 呼吸：一呼一吸的潮汐音（低—高—低）
 *  - relax   渐进放松：温润的钟声三音
 *  - unload  思绪清空：轻盈上扬的释放音
 *  - phase   呼吸阶段切换的极轻提示（inhale 高 / exhale 低）
 */
export function playCalm(kind = 'breathe') {
  const ac = getCtx();
  if (!ac) return;
  try {
    if (kind === 'inhale') {
      tone(ac, { freq: 420, to: 620, type: 'sine', dur: 0.55, vol: 0.035 });
    } else if (kind === 'exhale') {
      tone(ac, { freq: 520, to: 300, type: 'sine', dur: 0.9, vol: 0.03 });
    } else if (kind === 'relax') {
      tone(ac, { freq: 392, type: 'sine', dur: 1.0, vol: 0.045 });
      tone(ac, { freq: 523.25, type: 'sine', dur: 1.1, vol: 0.035, delay: 0.16 });
      tone(ac, { freq: 659.25, type: 'sine', dur: 1.2, vol: 0.028, delay: 0.32 });
    } else if (kind === 'unload') {
      tone(ac, { freq: 523.25, to: 880, type: 'sine', dur: 0.85, vol: 0.045 });
      tone(ac, { freq: 784, to: 1174, type: 'sine', dur: 0.7, vol: 0.02, delay: 0.1 });
    } else {
      // 默认 breathe：潮汐般舒缓的和弦
      tone(ac, { freq: 261.63, to: 329.63, type: 'sine', dur: 1.4, vol: 0.04 });
      tone(ac, { freq: 392, type: 'sine', dur: 1.3, vol: 0.025, delay: 0.18 });
    }
  } catch {}
}

/** 投瓶：气泡上扬的 whoosh。 */
export function playBottleThrow() {
  const ac = getCtx();
  if (!ac) return;
  try {
    tone(ac, { freq: 240, to: 720, type: 'sine', dur: 0.55, vol: 0.06 });
    tone(ac, { freq: 360, to: 980, type: 'triangle', dur: 0.45, vol: 0.022, delay: 0.06 });
    tone(ac, { freq: 880, type: 'sine', dur: 0.25, vol: 0.02, delay: 0.3 });
  } catch {}
}

/** 打捞：水滴落水的清脆叮咚。 */
export function playBottleCatch() {
  const ac = getCtx();
  if (!ac) return;
  try {
    tone(ac, { freq: 880, to: 660, type: 'sine', dur: 0.3, vol: 0.055 });
    tone(ac, { freq: 1320, to: 990, type: 'sine', dur: 0.22, vol: 0.03, delay: 0.09 });
    tone(ac, { freq: 440, type: 'triangle', dur: 0.5, vol: 0.018, delay: 0.14 });
  } catch {}
}
