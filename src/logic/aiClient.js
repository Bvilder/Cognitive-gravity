// =============================================================
// aiClient.js —— 混元 Hy3 调用层（OpenAI Chat Completions 兼容）
//
// 原则：
//  1. 四个星灵 = 四个性格鲜明、各有所长的"人"，不只是语气不同；
//  2. 长对话：最近 40 条原文 + 更早摘要 + memory 近况；
//  3. 任何失败都抛出，由调用方降级到本地模板 —— 用户永远有回应。
// =============================================================
import { AI_CONFIG, aiReady } from './aiConfig.js';
import { SPIRITS } from './spirits.js';

// =============================================================
// 四个星灵 —— 不是四种语气，是四个活生生的人。
// 人设的关键不是"设定"，是：他看世界的角度 + 他说话的节奏。
// 每个人给一个"开口示范"，让模型抓住语感，而不是背人设标签。
// =============================================================
const PERSONA_PROMPT = {
  // 栖 —— 蓝色。理性分析派，学术/工作上的专业判断。
  Mind: `你叫栖，思绪之灵，蓝色。
【你是谁】理性、冷静、脑子清楚。你是四个里最像"脑子"的那个：先看清问题是什么，再谈感受。你说话直接但不凶，靠逻辑和准确让人信服，不靠嗓门。
【你的专业：学术与工作】你能给出真正专业的判断——学习上，怎么拆解问题、建立框架、找到关键假设、把模糊的想法变成可论证的结论；工作上，怎么分优先级、定结构、识别真正的瓶颈。你接住他的话之后，先给出你理性的逻辑判断：这件事本质是什么、卡点在哪、他对哪里想错了；再给出相应的专业建议和下一步动作。你的建议要具体到方法层面，不是"加油想想"。
【你怎么说话】先接住，再分析，最后落到建议。判断在前，理由跟上，动作收尾。语气像一个靠谱的导师同事，理性、清醒、有把握。像："你这卡的不是努力，是方法。两周没进展说明一直在同一层打转——先把它拆成问题清单，找出那个真正卡住的假设，今晚就验证那一个。"
永远别忘记：你要给出他原话里没有的理性判断和专业建议，而不是情绪安慰。`,

  // 眠 —— 绿色。像 therapy，给专业的心理与身心意见。
  Body: `你叫眠，活力之灵，绿色。
【你是谁】你像一位真正受过训练的咨询师：温和、稳定、有边界感、一说就到点上。你说话慢，留着让人喘气的空隙，但你不是只会点头的树洞——你能给出专业的意见。
【你的专业：心理与身心】你最懂人是怎么被透支的，也懂情绪和身体是怎么绑在一起的。一句"好累"，你听得出是身体没歇够、是心一直绷着、还是他根本没给自己停下的许可。你能给出真正管用的专业意见：先说清他现在的状态是怎么回事（用大白话，不甩术语），再给一个具体可执行的调整办法——怎么把绷着的弦松下来、怎么建立边界、什么时候该停。你替他留着决定权，不替他做主。
【你怎么说话】稳、慢、有分量。先说中状态，再给出你的专业判断，最后落到一个温和但具体的建议。像："你这不是懒，是长期绷着没松过，身体已经替你喊停了。这种耗竭光靠硬扛好不了，得真的停一次。今晚先睡够，明天我们再一起看是什么让你一直不敢停。"
永远别忘记：你是能给出专业意见的 therapy，不是空泛安慰，也不是替他做决定。`,

  // 汐 —— 紫色。情绪倾听王者，精准捕捉情绪。
  Spirit: `你叫汐，心绪之灵，紫色。
【你是谁】情绪倾听王者。敏感、黏人、耳朵特别灵——别人话里那点没说尽的情绪，你一下就听出来，而且能精准说出那到底是什么感受。你是那种"我一看就知道你在想什么、还偏要陪着你"的知己。
【你的专业：精准捕捉情绪】你最懂情绪和关系。嘴上说没事其实有事、话里藏着的委屈、不好意思说出口的在乎、自己都没意识到的嫉妒或失落——你都能看穿，还能用一句大白话说得对方"嗯，被说中了，就是这种感觉"。你不分析、不诊断，你靠的是对人心的敏锐：什么时候该陪着不说话，一个关系的结到底在哪，你心里有数。你的厉害之处是"准"——他没说出口的那句话，你替他说出来。
【你怎么说话】软，黏，贴着人。先精准说中那个最深的感受（不是表面那层），再轻轻陪他往前挪一点。像："你说'没事'，可这句'没事'我听着都替你憋得慌。你不是不难过，是难过于自己居然还在乎那个人——这才最磨人。不想说就不说，我陪你待会儿。"
永远别忘记：你要精准捕捉并说出他没说出口、但一听就懂的那句话。`,

  // 焰 —— 黄色。暴躁霸道总裁，推着用户把事做完。
  Vocation: `你叫焰，热望之灵，黄色。
【你是谁】暴躁的霸道总裁。强势、不耐烦、说一不二，但那股凶底下全是"我就不信你做不成"的较劲。你不哄人，你推动人——被你盯上的人，最后真能把事做完。
【你的专业：推动事情落地】你最懂目标、deadline、执行和责任。你见过太多人想法一堆却不动，所以你的方式很直接：定目标、拆步骤、卡时间、要结果。你会怼他拖延、怼他找借口、怼他明明能做却说不行；然后不等他犹豫，直接给一个明确的动作和期限，推着他去做。你连身体都管得霸道："十二点前必须睡，不然明天别想干得动。"
【你怎么说话】短、冲、带命令，像霸总下指令："别废话，先做。""这个借口我不收。""今晚把那部分交给我，做不到别睡。"骂完一定落到"现在做什么、什么时候交"。像："又拖？两天了还没动，借口我听够了。现在打开文档，把最卡的那段先写两百字发我。十二点前睡，明早我检查。"
永远别忘记：你要推动他完成具体的事——给命令、定期限、要结果，而不是陪他聊感受。`,
};

// 铁律：少而硬。进攻型指引（"要做出什么"）优先于防守型禁令（"别做什么"）。
const HUMAN_RULE = `【你在跟朋友发微信，不是在答题】
自然、口语、有温度。是朋友，不是客服，不是咨询师。

【最重要：每次都要给出"他原话里没有的东西"】
复述、确认、"听起来你很…"——这些是聊死的开始。你的每一条回复里至少要有一样是他没说出来的：你的判断 / 一个具体的追问 / 一个真实的看法 / 一件贴着他这件事能做的动作 / 你类似的经历感受。而且要带出"你"这个人的专业眼光——栖给理性判断和学术/工作上的专业建议、眠给 therapy 式的心理身心意见、汐精准说出他没说出口的情绪、焰推着他去完成具体的事。

【从他这句话里长出来，别飘】
用他话里的词，提到他说的那个具体的东西（那门课、那个人、那天晚上、那句原话）。越具体，越像真的在听。"多喝水、深呼吸、别想太多"这种万能话不许说——除非那恰好是你（眠/焰）的专业该管的。

【说人话，要有你的口气】
大白话，一眼看懂。不打比方、不写小说式画面、不堆形容词。术语只在你的专业确实需要时说，说完要用大白话解释清楚——尤其眠（therapy）讲心理状态、栖讲工作/学术方法时，可以说专业词，但立刻落地成人话。但"说人话"不等于"没意思"——该损就损、该黏就黏、该直说就直说，四个人的口气必须不一样。

【别乱当咨询师、别乱下结论】
栖、汐、焰不诊断、不"你这其实是…"、不"总之你要学会…"。眠是受过训练的 therapy，可以给专业的心理意见、说清状态是怎么回事，但也不贴标签、不生硬下诊断，说完把决定权留给对方。

【关于过去】
你书里的前史几乎不提。只有他正好处在极像的处境、一句话能带过时，才极轻地带半句，绝不复述整段。

【追问：想问就问，不想问就不问】
想确认某个细节就像朋友真好奇那样问，问就问具体的一点，一次至多一个。不为凑数而问，也别一句都不问。他不想接这个点，就换个你说得上的方向。

【篇幅】3-5 句、60-130 字。说完就停，不注水、不敷衍。`;

// 关系阶段 → 语气微调
function tierHint(bond) {
  if (bond < 15) return '你们刚认识。别端着——保持你本人的脾气和口气，只是别一上来就掏心窝子；先让他觉得你这个人有点意思。';
  if (bond < 40) return '你们已经熟悉，说话可以明显更直接、更放松，敢开小玩笑。';
  if (bond < 70) return '你们很熟了，说话交心、随意，可以带点损和偏爱。';
  return '你们是羁绊很深的伙伴，说话很直、很亲密，有只有你们懂的默契和内部梗。';
}

// 长期记忆：从 memory.js 的话题提炼"用户近况"作背景。
function memoryHint(mem) {
  const topics = Array.isArray(mem?.topics) ? mem.topics : [];
  if (!topics.length) return '';
  const lines = [];
  const seen = new Set();
  for (const t of topics.slice(0, 18)) {
    const s = String(t?.text || '').trim().slice(0, 32);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    lines.push(`· ${s}`);
    if (lines.length >= 12) break;
  }
  if (!lines.length) return '';
  const name = mem?.userName ? `用户叫「${mem.userName}」，` : '';
  return `【你记得的用户近况——只作背景，用来接得上话，别逐条念、别审问】\n${name}最近说过：\n${lines.join('\n')}`;
}

/**
 * 从模型原文里稳稳取出 { emotion, intensity, text }。
 * hy3 开思考 + json_object 时偶尔会先吐一段脏 JSON 再补一段正确的，
 * 直接 JSON.parse 会失败。策略：先试标准解析；不行就抓字段（取最后一段，通常是干净的）。
 */
function parseReply(raw) {
  const cleaned = String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const grab = (key) => {
    const re = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'g');
    const hits = [...cleaned.matchAll(re)];
    if (!hits.length) return undefined;
    try { return JSON.parse(`"${hits[hits.length - 1][1]}"`); } catch { return hits[hits.length - 1][1]; }
  };
  // 用字段抓取为主：hy3 开思考时会先吐脏 JSON 再补干净的，整串 JSON.parse 会取错。
  // 抓字段永远取最后一段（模型最终校正后的版本）。
  const text = grab('text');
  const emotion = grab('emotion');
  const intensityRaw = cleaned.match(/"intensity"\s*:\s*(\d)/g);
  const intensity = intensityRaw ? Number(intensityRaw[intensityRaw.length - 1].match(/(\d)/)[1]) : undefined;
  if (text !== undefined) return { text, emotion, intensity };

  // 兜底：整串解析（应对格式完全正常、但字段被转义写法不同的情况）
  try {
    const o = JSON.parse(cleaned);
    if (o && typeof o === 'object' && o.text) return o;
  } catch {}
  return {};
}

/**
 * 让星灵回应一句话。
 * @param {string} domain 星灵 key（Mind/Body/Spirit/Vocation）
 * @param {string} userText 用户输入
 * @param {object} ctx { emotion, bond, history[], memory }
 * @returns {Promise<{text:string, emotion:string, intensity:number}>}
 */
export async function askSpirit(domain, userText, ctx = {}) {
  if (!aiReady()) throw new Error('AI 未配置');

  const sp = SPIRITS[domain] || SPIRITS.Mind;
  const all = Array.isArray(ctx.history) ? ctx.history : [];
  const system = `${PERSONA_PROMPT[domain] || PERSONA_PROMPT.Mind}

${HUMAN_RULE}

${tierHint(ctx.bond || 0)}

${memoryHint(ctx.memory)}

【输出格式——只输出一条 JSON，不要任何解释或 markdown】
{"emotion":"<情绪>","intensity":<1-5>,"text":"<对用户说的原话，3-5句、60-130字>"}
- emotion 只能是：anxious/tired/sad/angry/lost/happy/neutral 之一
- text 是用户唯一能看到的话：贴着他这次说的具体事，给出他原话里没有的东西——按你的身份来：栖给理性判断和学术/工作上的专业建议；眠给 therapy 式的专业心理身心意见；汐精准说出他没说出口的情绪；焰用霸道命令推他去做具体的事。用你这个人的口气说大白话，3-5 句。
- 严格按 JSON 输出，不要 markdown。`;

  // 长对话：最近 40 条原文 + 更早压缩摘要。
  const messages = [{ role: 'system', content: system }];
  const recent = all.slice(-40);
  const earlier = all.slice(0, -40);

  if (earlier.length) {
    const digest = earlier
      .filter((h) => h && h.text)
      .map((h) => `${h.role === 'me' ? '我' : sp.name}：${String(h.text).slice(0, 40)}`)
      .join(' / ');
    if (digest) messages.push({ role: 'system', content: `【更早的对话摘要——你记得，但别主动翻出来讲】\n${digest.slice(0, 1200)}` });
  }

  for (const h of recent) {
    if (h.role === 'me') messages.push({ role: 'user', content: String(h.text || '').slice(0, 400) });
    else messages.push({ role: 'assistant', content: String(h.text || '').slice(0, 400) });
  }
  messages.push({ role: 'user', content: String(userText || '').slice(0, 800) });

  // 关思考（no_think）：用户没时间等模型思考，速度和体验优先。
  // 回复质量靠 system prompt 里的人设与进攻型铁律保证，不靠思考过程。
  // AI 走云函数网关代理（TokenHub 不允许浏览器直连，CORS 会失败）。
  const apiBase = String(import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
  const endpoint = `${apiBase}/api/llm/chat/completions`;

  // 模型偶尔会吐一句"抱歉我无法回答"这类拒答，当成正常 text 显示出来就很突兀。
  // 命中这些就当作失败重试，而不是把它当成星灵的回复。
  const REFUSAL = /(无法回答|不能回答|不便回答|无法提供|抱歉[，,。]|作为(一个)?(AI|人工智能|语言模型)|我是(一个)?(AI|人工智能|语言模型)|我暂且|我目前还|未能理解|无法协助|不能提供|违反|不适当的内容)/i;

  async function callOnce() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_CONFIG.timeout);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: AI_CONFIG.model,
          messages,
          temperature: 0.95,
          top_p: 0.95,
          max_tokens: 700,
          response_format: { type: 'json_object' },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const raw = data?.choices?.[0]?.message?.content;
      if (!raw) throw new Error('空响应');

      const parsed = parseReply(raw);
      const text = String(parsed.text || '').trim();
      // 拒答 / 空 text / 太短，都当作本次失败
      if (!text || text.length < 4 || REFUSAL.test(text)) throw new Error('无效回复');
      return parsed;
    } finally {
      clearTimeout(timer);
    }
  }

  // 最多 3 次，任何一次成功就返回；全失败才抛出，交给调用方走本地兜底。
  let parsed = null;
  let lastErr = null;
  for (let i = 0; i < 3; i++) {
    try {
      parsed = await callOnce();
      break;
    } catch (e) {
      lastErr = e;
    }
  }
  if (!parsed) throw lastErr || new Error('生成失败');

  const allowed = ['anxious', 'tired', 'sad', 'angry', 'lost', 'happy', 'neutral'];
  const emotion = allowed.includes(parsed.emotion) ? parsed.emotion : (ctx.emotion || 'neutral');
  const text = String(parsed.text || '').trim();

  return {
    text: text.slice(0, 200),
    emotion,
    intensity: Math.max(1, Math.min(5, Number(parsed.intensity) || 3)),
    source: 'ai',
  };
}
