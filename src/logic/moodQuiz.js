// =============================================================
// moodQuiz.js —— 「此刻该找谁」测评
// 3 个问题，每个选项给四个星域加权，算出此刻最该找的星灵。
// 确定性：同样答案永远同样结果，可解释（给出推荐理由）。
// =============================================================
import { SPIRITS } from './spirits.js';

export const QUIZ = [
  {
    id: 'q1',
    question: '此刻最缠着你的是什么？',
    options: [
      { label: '一件想不清楚的事', weights: { Mind: 3, Vocation: 1 } },
      { label: '身体累，撑不动了', weights: { Body: 3, Spirit: 1 } },
      { label: '心里堵得慌，说不出', weights: { Spirit: 3, Body: 1 } },
      { label: '有想做的事，但动不了', weights: { Vocation: 3, Mind: 1 } },
    ],
  },
  {
    id: 'q2',
    question: '现在你更想要什么？',
    options: [
      { label: '有人陪我待会儿，听我说', weights: { Spirit: 3 } },
      { label: '有人推我一把，别让我停', weights: { Vocation: 3 } },
      { label: '别管情绪，让我歇一下', weights: { Body: 3 } },
      { label: '帮我把事情理清楚', weights: { Mind: 3 } },
    ],
  },
  {
    id: 'q3',
    question: '此刻你的状态更接近？',
    options: [
      { label: '焦虑、脑子停不下来', weights: { Mind: 2, Body: 1 } },
      { label: '疲惫、哪儿都不舒服', weights: { Body: 3 } },
      { label: '低落、委屈、想哭', weights: { Spirit: 3 } },
      { label: '迷茫、提不起劲', weights: { Vocation: 2, Spirit: 1 } },
    ],
  },
];

// 根据答案（每题的 option index 数组）算出推荐
export function resolveQuiz(answers) {
  const score = { Mind: 0, Body: 0, Spirit: 0, Vocation: 0 };
  QUIZ.forEach((q, i) => {
    const opt = q.options[answers[i]];
    if (!opt) return;
    for (const [k, v] of Object.entries(opt.weights)) score[k] = (score[k] || 0) + v;
  });
  const domain = Object.entries(score).sort((a, b) => b[1] - a[1])[0][0];
  return { domain, spirit: SPIRITS[domain], score };
}

// 推荐理由（按胜出星灵，用它的口吻说一句话）
export function recommendLine(domain) {
  return {
    Mind: '脑子里那团乱麻，别缠了——先做一件小事，我陪你把它冲开。',
    Body: '别急，先坐下来。我们一点点把事情捋清楚，什么都不用瞒。',
    Spirit: '不用整理好再来，原样丢给我。我陪你待着，哪也不去。',
    Vocation: '行了，别想那么多。先去喝口水、歇一下，什么都不如你身体重要。',
  }[domain] || '';
}
