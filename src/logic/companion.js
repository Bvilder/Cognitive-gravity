// =============================================================
// companion.js —— AI 陪伴伙伴的人格与对话内核（前端预览版）
// 现在用「情绪识别 + 共情模板 + 知乎经验占位」驱动；
// 接真 AI 时只替换 respond() 内部实现，签名和返回结构不变。
//
// 返回结构：
//   { text, emotion, experience?, followups? }
//   experience = { from, story, takeaway }  —— 共情后给「别人走过来的经验」
// =============================================================

// 伙伴身份（可被用户改名，默认"小星"——中性、无强 IP）
export const COMPANION = {
  defaultName: '小星',
  persona: '温和、真诚、会倾听，不急着给建议，先接住情绪；懂你之后，会讲一个别人走过来的真实故事。',
};

// 粗粒度情绪识别（前端占位；真 AI 接入后由模型判断）
const EMO = {
  anxious: ['焦虑', '慌', '压力', '来不及', 'deadline', '担心', '怕', '紧张'],
  tired: ['累', '疲惫', '撑不住', '熬夜', '困', '倦', '没精力'],
  sad: ['难过', 'emo', '崩溃', '哭', '失落', '委屈', '低落', '孤独'],
  angry: ['气', '烦', '恼火', '愤怒', '受不了', '讨厌'],
  lost: ['迷茫', '不知道', '没意义', '空', '找不到', '方向'],
  happy: ['开心', '高兴', '好事', '成了', '太好了', '幸福', '兴奋'],
};

export function detectEmotion(text) {
  const t = String(text || '');
  for (const [emo, kws] of Object.entries(EMO)) {
    if (kws.some((k) => t.includes(k))) return emo;
  }
  return 'neutral';
}

// AI 真的失败（重试也无效）时的兜底：诚实承认这次没接住。
// 不再从模板台词库抽一句——那种话装作听懂了、却和前文接不上，很突兀。
const HONEST_FALLBACK = {
  Mind: '这句我一时没接住，我答不上来——你再说具体点？',
  Body: '这次我没太跟上，先答不上来，你慢慢再说一遍。',
  Spirit: '这句我没听懂，答不上来，你愿意再说一遍吗？',
  Vocation: '靠，这句我没接住——答不上来，再说一遍。',
};
function honestFallback(domain) {
  return HONEST_FALLBACK[domain] || '这句我没接住，答不上来，你再说一遍？';
}

// 共情开场（先接住情绪，不急着建议）
const EMPATHY = {
  anxious: ['听起来这件事压得你有点喘不过气。', '别急，我们先把它一点点说清楚。'],
  tired: ['你已经很努力地撑着了，累是很正常的。', '先歇一下，和我说说。'],
  sad: ['我在。难过的时候不用假装没事。', '把它说出来，会轻一点。'],
  angry: ['这确实挺让人上火的。', '先把气撒给我，没关系。'],
  lost: ['迷茫的时候，先不用逼自己找到答案。', '我们慢慢理。'],
  happy: ['真为你高兴！', '这种时刻值得好好记下来。'],
  neutral: ['我在听。', '愿意的话，多和我说一点。'],
};

// 知乎经验占位库（接真 zhihu-cli 后替换为真实检索结果）
const EXPERIENCE_POOL = {
  anxious: {
    from: '一位知乎答主',
    story: '他曾经也因为项目 deadline 连续失眠，后来发现焦虑大多来自"把所有事堆在脑子里同时想"。',
    takeaway: '把脑子里盘旋的事，写成一张清单——焦虑会先降一半。',
  },
  tired: {
    from: '一位知乎答主',
    story: '她长期疲惫到怀疑自己是不是"废了"，直到意识到那不是懒，是身体在替她喊停。',
    takeaway: '先补一次好觉，再谈效率。身体是所有事的底座。',
  },
  sad: {
    from: '一位知乎答主',
    story: '他说成年人的崩溃往往悄无声息，而真正帮他走出来的，是给一个老朋友发了条消息。',
    takeaway: '难过时别硬扛，主动联结一个人，哪怕只说一句话。',
  },
  lost: {
    from: '一位知乎答主',
    story: '她迷茫了整整一年，后来不再追问"人生的意义"，而是先把眼前一件小事做好。',
    takeaway: '意义是做出来的，不是想出来的。先做一件具体的小事。',
  },
  neutral: {
    from: '一位知乎答主',
    story: '有人分享说，每天和自己对话十分钟，比刷一小时手机更让人安定。',
    takeaway: '给自己留一点安静的对话时间。',
  },
};

import { spiritsRespond, spiritLine, SPIRITS } from './spirits.js';
import { talkTo } from './spiritStore.js';
import { loadMemory } from './memory.js';
import { loadChat } from './chatStore.js';
import { imprint, archaeology, galaxySummary } from './galaxyStore.js';
import { recordBodySignal } from './bodyCare.js';
import { recordEmotion } from './emotionSea.js';
import { DOMAINS, EMOTION_DOMAIN, EMOTION_TONE } from './galaxy.js';

/**
 * respond(userText, ctx) —— 生成伙伴回应（陪伴 × 活星系 × 深度星灵）
 * 返回 { emotion, spirits:[{spirit,text}], conflict?, bond?, experience?, imprint, archaeology?, followups? }
 */
export async function respond(userText, ctx = {}) {
  await new Promise((r) => setTimeout(r, 520));
  const emotion = detectEmotion(userText);

  // 1) 雕刻星系（对话↔星系双向绑定）
  const imp = imprint({ text: userText, emotion });

  // 2) 多重星灵发言 + 可能的站队分歧
  const sp = spiritsRespond(emotion);
  // 主发言星灵关系值增长
  const mainDomain = EMOTION_DOMAIN[emotion] || 'Mind';
  const bond = talkTo(mainDomain, 5);

  // 3) 开心
  if (emotion === 'happy') {
    return {
      emotion,
      spirits: sp.lines,
      conflict: sp.conflict,
      bond,
      imprint: imp,
      followups: imp.newStar ? ['看看它变成的星'] : ['再聊聊别的'],
    };
  }

  // 4) 负面/中性
  const exp = EXPERIENCE_POOL[emotion] || EXPERIENCE_POOL.neutral;
  // ★ 落地化：考古不再随机塞进对话流，改由用户在能力面板主动挖掘（确定性因果）
  return {
    emotion,
    spirits: sp.lines,
    conflict: sp.conflict,
    bond,
    experience: exp,
    imprint: imp,
    archaeology: null,
    followups: ['这个经验对我有用', '我还想多说说', '陪我待一会儿就好'],
  };
}

// 首次见面的问候（根据是否认识用户而不同）
export function greeting(ctx = {}) {
  const name = ctx.name || COMPANION.defaultName;
  if (ctx.userName) {
    const last = ctx.lastTopic;
    if (last) return `嘿，${ctx.userName}。上次你提到"${last}"，后来还好吗？`;
    return `${ctx.userName}，你来了。今天过得怎么样？`;
  }
  return `你好，我是${name}，住在这片星空里。还不太认识你——今天，想和我说点什么？`;
}

/**
 * respondTo(domain, userText) —— 单星灵专属对话（星系为主的入口）
 * 只让指定星灵回应，并点亮「它自己」的星域（而非按情绪映射），
 * 这样「和谁聊，谁的星域就更亮、关系值就涨」——为后续每个星灵的专属小星球铺路。
 * 返回 { emotion, text, spirit, imprint, bond, followups }
 */
export async function respondTo(domain, userText, ctx = {}) {
  const key = SPIRITS[domain] ? domain : 'Mind';
  const localEmotion = detectEmotion(userText);

  // ── 1) 尝试真实 AI（理解 + 按人设生成台词）──
  // 任何失败都静默降级到本地模板，用户永远有回应。
  let text = null;
  let emotion = localEmotion;
  let source = 'local';
  try {
    const { askSpirit } = await import('./aiClient.js');
    // 对话历史：UI 传入优先；没传就从持久化 store 兜底，保证长对话不断线
    const history = Array.isArray(ctx.history) && ctx.history.length
      ? ctx.history
      : loadChat(key);
    const ai = await askSpirit(key, userText, {
      emotion: localEmotion,
      bond: ctx.bond || 0,
      history,
      memory: loadMemory(),
    });
    text = ai.text;
    emotion = ai.emotion;
    source = 'ai';
  } catch {
    // 降级：AI 重试后仍失败，诚实说没接住，不再用和前文接不上的模板台词
    text = honestFallback(key);
    emotion = localEmotion;
  }

  // AI 模式下若没传固定延时，AI 请求本身就是延迟；本地模式保持可预期的节奏
  if (source === 'local') await new Promise((r) => setTimeout(r, 520));

  // ── 2) 副作用（AI / 本地共用）：雕刻星系、记录信号、涨关系 ──
  const imp = imprint({ text: userText, emotion, domain: key });
  const signalRes = recordBodySignal(userText);
  const emoRes = recordEmotion(emotion, userText);
  const bond = talkTo(key, 6);

  const growthHints = [];
  if (signalRes.changed) growthHints.push({ spirit: 'Body', label: '眠听懂了你的身体信号' });
  if (emoRes.specimen) growthHints.push({ spirit: 'Spirit', label: `汐把你的情绪命名为「${emoRes.specimen.name}」` });

  return {
    emotion,
    text,
    spirit: SPIRITS[key],
    imprint: imp,
    bond,
    followups: ['再多说一点', '换个话题', '先这样'],
    growthHints,
    source, // 'ai' | 'local' —— 便于调试/UI 显示
  };
}
