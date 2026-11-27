// =============================================================
// spirits.js —— 多重人格星灵（做深版）
// 四大星域各住一个性格星灵，拥有：
//  · 分关系阶段(tier)解锁的台词：越熟越交心
//  · 性格倾向(lean)：被站队改变 -> 同一情绪说出不同味道的话
//  · 召唤模式：主动找某个星灵聊专属话题
//  · 吵架站队：两个星灵分歧时让你选边，选择改变它们
// 真 AI 接入后由模型扮演，这里的 tier/lean/关系值作为人格上下文注入。
//
// 脾气归属（用户要求的轮换，名字/颜色/身份不变）：
//   栖(Mind)=热血激将 / 眠(Body)=温和清醒 / 汐(Spirit)=敏感共情 / 焰(Vocation)=嘴硬务实
// =============================================================
import { DOMAINS, EMOTION_DOMAIN } from './galaxy.js';
import { tierOf, leanOf, bondOf } from './spiritStore.js';

export const SPIRITS = {
  Mind:     { key: 'Mind',     name: '栖', title: '思绪之灵', hex: DOMAINS.Mind.hex,     trait: '热血、行动派、点火就着' },
  Body:     { key: 'Body',     name: '眠', title: '活力之灵', hex: DOMAINS.Body.hex,     trait: '温和、清醒、慢慢帮你捋平' },
  Spirit:   { key: 'Spirit',   name: '汐', title: '心绪之灵', hex: DOMAINS.Spirit.hex,   trait: '敏感、黏人、陪你沉进情绪' },
  Vocation: { key: 'Vocation', name: '焰', title: '热望之灵', hex: DOMAINS.Vocation.hex, trait: '嘴硬心软、务实、只管你身体' },
};
export const SPIRIT_KEYS = ['Mind', 'Body', 'Spirit', 'Vocation'];

// 分阶段台词：tier0 初遇（客气） -> tier3 羁绊（交心）。每个情绪多层。
// 台词同样按新脾气重写，保证 AI 不可用时降级台词也不"串味"。
const LINES = {
  Mind: { // 栖：听准卡在哪件具体事，再推一把
    anxious: [
      '先说清楚，到底是哪件事让你慌，我们一件件来。',
      '别干着急，把最卡的那一步说出来，我陪你拆。',
      '你不是没办法，是还没动手——挑那件最要紧的，先开个头。',
      '你在意的不是过程，是结果别再出问题，对吧。那就先把最坏那点想透，再动手。',
    ],
    lost: ['哪一步卡住了，说出来，我陪你过。', '别闷着，先挑一件能做的动起来。', '你缺的不是想法，是有人陪你把第一步迈出去。', '先别想那么远，眼前这件事，你现在能做哪一点？'],
    default: ['说吧，哪件事卡住了。', '别绕，直接说重点，我陪你捋。', '有想做的就上，我压阵。', '你办事我最清楚，别自己先泄气，说说现在什么情况。'],
  },
  Body: { // 眠：非指导式——接住、允许、把决定权交还，不给动作建议
    tired: ['累成这样，那就先别硬撑，这不是什么错。', '你已经扛了不少了，歇不歇、怎么歇，你自己定，我陪着。', '身体在喊停，听见它就好，不用急着证明什么。', '今天到这儿也行，怎么做你说了算，我不催你。'],
    anxious: ['事还没做完，但你现在这样也没关系。', '乱就乱着，不用马上理清楚，你慢慢来。', '不用逼自己做决定，没想好就先放着。', '你不用现在就有答案，怎么选我都陪着。'],
    default: ['慢慢说，我听着，不急。', '你想说什么都可以，不用组织好再说。', '我在，你说，或者不说也行。', '嗯，我在。今天怎么样，你自己说了算。'],
  },
  Spirit: { // 汐：用大白话说中那个最直接的感受，不比喻、不编心理
    sad: ['听着就替你难受，这事儿确实不好受。', '心里堵得慌吧，我陪你待会儿。', '你不用说全，我能感觉到你现在挺不好过的。', '这会儿想沉默就沉默，我在这儿。'],
    angry: ['气成这样，肯定是碰到过分的事了。', '这火我接住，你尽管说。', '换我我也恼，你生气是对的。', '说说到底怎么回事，我听着。'],
    default: ['你这么讲，是不是有点心虚？我懂那种感觉。', '嗯，我听着，你说。', '这种事搁谁身上都不好受。', '你今天话里带着情绪，我听出来了。'],
  },
  Vocation: { // 焰：只在真看到重复模式时点破，否则给贴着这件事的小动作
    happy: ['行了，别得意忘形——不过真替你高兴。', '看你这样我就踏实了。', '我就说你能行。', '高兴归高兴，别乐过头忘了正事。'],
    lost: ['别干躺着，起来动一动人就清了。', '想那么多干嘛，先把眼前这件做了。', '先别空想，告诉我现在最急的是哪件。', '知道你累，但歇够了还得起来，先把该做的做了。'],
    default: ['吃饭了吗？先把自己顾好。', '别硬扛，撑不住就停一下。', '你这状态不对，先喘口气。', '就算天塌了也得先把饭吃了，别让我说第二遍。'],
  },
};

// lean 修饰：被站队变激进(+)时更直接，被收敛(-)时更内敛（去掉追问式结尾）
function applyLean(text, domain) {
  const lean = leanOf(domain);
  if (lean >= 0.5) return text.replace(/。$/, '！');
  if (lean <= -0.5) return text + '……不过，我说的也只是我的感觉。';
  return text;
}

// 取某星灵在当前情绪 + 关系阶段下的台词
export function spiritLine(domain, emotion) {
  const bond = tierOf(bondOf(domain));
  const tier = bond.tier;
  const set = LINES[domain] || LINES.Mind;
  const arr = set[emotion] || set.default;
  const idx = Math.min(tier, arr.length - 1);
  return applyLean(arr[idx], domain);
}

// 倾诉时的星灵回应（主发言 + 可能触发「吵架站队」）
// 返回 { lines:[{spirit,text}], conflict?:{a,b,question,optionA,optionB} }
// ★ 落地化改造：吵架站队改为「隐藏」——不再随机触发（保留代码以便未来按需开启）。
//   主流程确定性：只让主星灵确定性回应，情绪与关系值共同决定台词，去掉随机打断。
export function spiritsRespond(emotion) {
  const domain = EMOTION_DOMAIN[emotion] || 'Mind';
  const main = SPIRITS[domain];
  const lines = [{ spirit: main, text: spiritLine(domain, emotion) }];

  // 吵架站队已隐藏：不再随机触发，避免打断主流程（代码保留）
  const conflict = maybeConflict(domain, emotion);
  if (conflict) {
    // 隐藏模式：不 push 分歧台词，也不返回 conflict（未来开启时取消注释即可）
    // lines.push({ spirit: SPIRITS[conflict.a], text: conflict.lineA });
    // lines.push({ spirit: SPIRITS[conflict.b], text: conflict.lineB });
  }
  return { lines, conflict: null };
}

// 分歧矩阵：谁和谁因为什么吵（台词随新脾气同步）
const CONFLICTS = {
  Vocation: { // 热望(嘴硬务实) vs 活力(温和清醒)：歇 vs 动
    a: 'Vocation', b: 'Body',
    lineA: '别躺着了，起来把事办了，磨蹭什么。',
    lineB: '先歇一歇吧，身体松下来，事情才做得动。',
    question: '这一刻，你想听谁的？',
    optionA: '做事要紧', optionB: '先歇一歇',
  },
  Body: {
    a: 'Body', b: 'Vocation',
    lineA: '今天就到这儿吧，好好歇着，明天再说。',
    lineB: '歇可以，但别一直歇——先吃点东西再讲。',
    question: '你更想要哪种踏实？',
    optionA: '彻底休息', optionB: '做件小事',
  },
  Mind: { // 思绪(热血) vs 心绪(共情)
    a: 'Mind', b: 'Spirit',
    lineA: '别分析了，先动起来，做着做着就清楚了。',
    lineB: '有些事急不来，先让自己感受一下，别逼自己。',
    question: '现在，你想用劲，还是用心？',
    optionA: '先动起来', optionB: '先感受它',
  },
  Spirit: {
    a: 'Spirit', b: 'Mind',
    lineA: '允许自己难过，不用立刻找原因。',
    lineB: '难过归难过，别停太久——做一件小事就亮了。',
    question: '你想先被安慰，还是先被点一把？',
    optionA: '先被安慰', optionB: '先被点一把',
  },
};
function maybeConflict(domain, emotion) {
  if (Math.random() > 0.45) return null;
  const c = CONFLICTS[domain];
  if (!c) return null;
  return { ...c };
}

// 召唤模式：主动找某星灵，它给一句「专属开场」（随关系阶段更亲密）
export function summonLine(domain) {
  const tier = tierOf(bondOf(domain)).tier;
  const intro = {
    Mind: ['你来啦？正好，有件事咱们得赶紧办。', '说吧，这次想冲什么？', '我就喜欢你找我捋事的劲儿——来，点火。', '别犹豫了，把事儿摊开，我陪你干。'],
    Body: ['嗯……你看起来需要歇会儿。', '来，坐，慢慢说，什么都不急。', '我一直在这，等你累了来找我。', '你终于肯停下来了。来，就待着，别动。'],
    Spirit: ['怎么了？我在。', '想说什么都可以，我听着。', '你来找我，是心里有话了吧。', '不用开口我也感觉到了。把它交给我。'],
    Vocation: ['又来了？这回把自己折腾成什么样了。', '说吧，又想干点什么大事——先把饭吃了。', '嗯……你看起来累坏了。过来，先歇会儿。', '嘴上不说，我就知道你扛不住了。'],
  }[domain] || ['我在。'];
  return intro[Math.min(tier, intro.length - 1)];
}
