// =============================================================
// bottleAi.js —— 漂流瓶 × 星灵 API × 知乎回声
// 所有回信都走星灵 API；失败时才降级到本地温和兜底。
// =============================================================
import { askSpirit } from './aiClient.js';
import { EMOTION_DOMAIN } from './galaxy.js';
import { takeDueSentBottles, pushIncomingReply } from './bottleStore.js';

const REPLY_DOMAIN = {
  happy: 'Body',
  encourage: 'Spirit',
  sad: 'Spirit',
  anxious: 'Mind',
  tired: 'Body',
  lonely: 'Spirit',
  angry: 'Vocation',
  lost: 'Mind',
  neutral: 'Spirit',
};

const FALLBACK = {
  happy: '看到你的开心，我也跟着亮了一下。这样的时刻值得好好收着。',
  encourage: '收到了。你愿意把这句话投出来，说明心里已经有一点光了。',
  sad: '我捞到了。你不用立刻好起来，先让这句话在这里停一会儿。',
  anxious: '先别把所有事一起扛。挑一件最小的、现在能做的，就够了。',
  tired: '累不是你不够努力，是身体在提醒你该停一下。先歇一会儿。',
  lonely: '我也在。今晚你投出这只瓶子的时候，就已经不是一个人了。',
  angry: '这事确实让人上火。你先把它说出来，别憋着。',
  lost: '迷茫时不急着找答案。先把眼前一件小事做好，路会慢慢显出来。',
  neutral: '我捞到了你的瓶子。你愿意多说说吗？',
};

function discussionHint(discussions = []) {
  const list = Array.isArray(discussions) ? discussions.slice(0, 2) : [];
  if (!list.length) return '';
  return `\n\n知乎上有人也在讨论类似问题：\n${list.map((d) => `· ${d.question}：${d.excerpt}`).join('\n')}`;
}

function topicHint(topic) {
  if (!topic) return '';
  return `\n\n这个瓶子关联的热搜话题是：${topic.title}。${topic.summary || ''}`;
}

export async function generateBottleReply({ text, emotion = 'encourage', discussions = [], topic = null, userThought = '' }) {
  const domain = REPLY_DOMAIN[emotion] || EMOTION_DOMAIN[emotion] || 'Spirit';
  const thought = String(userThought || '').trim().slice(0, 200);
  const prompt = `远方有人投出一只漂流瓶，请你以星灵身份写一封回信。

瓶子内容：
${String(text || '').slice(0, 300)}
${thought ? `\n对方写下的想法：\n${thought}\n` : ''}${topicHint(topic)}${discussionHint(discussions)}

要求：
1. 以你本人的口气回信：栖短促带判断、眠温和留白、汐说中没说出口的感受、焰嘴硬心软又管身体。别写客服腔、别写鸡汤体；
2. ${thought ? '一定要正面回应对方写下的那个想法，贴着他的话给出你的判断，别绕开去泛泛聊话题；\n' : ''}先接住他 bottle 里那点真实的情绪，再给出一样他原话里没有的东西——你的看法 / 一个具体的动作 / 一个戳到点上的问题；
3. 如果上面有知乎讨论，自然吸收它的观点，但要说人话，不要堆术语，也别像在转述资料；
4. 3-4 句，80-140 字，像真朋友认真读完写下的回信。`;

  try {
    const res = await askSpirit(domain, prompt, {
      emotion,
      bond: 30,
      history: [],
    });
    return {
      text: res.text,
      emotion: res.emotion || emotion,
      source: 'ai',
      spirit: domain,
    };
  } catch {
    return {
      text: FALLBACK[emotion] || FALLBACK.neutral,
      emotion,
      source: 'fallback',
      spirit: domain,
    };
  }
}

/** 投瓶后的星空回响：星灵先回，知乎讨论作为可展开的回声。 */
export async function generateStarEcho({ text, emotion, discussions = [], topic = null }) {
  return generateBottleReply({ text, emotion, discussions, topic });
}

/** 定时检查到期瓶子，用星灵 API 生成真正回信。 */
export async function checkAIReplies() {
  const due = takeDueSentBottles();
  const incoming = [];
  for (const bottle of due) {
    const reply = await generateBottleReply({
      text: bottle.text,
      emotion: bottle.emotion,
      discussions: bottle.discussions,
      topic: bottle.topic,
    });
    const r = pushIncomingReply(bottle.id, reply.text, reply.emotion, reply.source);
    if (r) incoming.push(r);
  }
  return incoming;
}
