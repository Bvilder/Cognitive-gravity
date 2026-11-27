// =============================================================
// stories.js —— 四星灵背景故事（阅读功能的数据层）
// 直接读取 世界观/ 目录下已写好的 md 正文，保持文档与阅读内容单一来源。
// 每个星灵 5 章，随关系值 bond 解锁：0 / 25 / 55 / 85 / 100。
// =============================================================

// Vite：把世界观/卷X-星灵/ 下的所有 md 以原始文本导入
const RAW = import.meta.glob('../../世界观/*/*.md', { query: '?raw', import: 'default', eager: true });

const FOLDER_DOMAIN = {
  '卷一-栖': 'Mind',
  '卷二-眠': 'Body',
  '卷三-汐': 'Spirit',
  '卷四-焰': 'Vocation',
};

const CN_NUM = { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4 };
const BONDS = [0, 25, 55, 85, 100];
const TIERS = ['初遇', '熟络', '交心', '羁绊', '共生'];

function parseBody(raw) {
  const lines = raw.split('\n');
  const titleLine = lines.find((l) => l.trim().startsWith('# '));
  let title = titleLine ? titleLine.trim().slice(2).trim() : '未命名';
  const ci = title.indexOf('：');
  const shortTitle = ci >= 0 ? title.slice(ci + 1).trim() : title;

  const body = lines
    .filter((l) => {
      const t = l.trim();
      if (t.startsWith('# ')) return false;       // 章标题
      if (t.startsWith('*解锁熟悉度')) return false; // 元信息
      if (t.startsWith('*（第') && t.includes('章完')) return false; // 章末标记
      if (t === '---') return false;              // 分隔线
      return true;
    })
    .join('\n')
    .trim();

  return { title: shortTitle, fullTitle: title, body };
}

function build() {
  const all = { Mind: [], Body: [], Spirit: [], Vocation: [] };
  for (const [path, raw] of Object.entries(RAW)) {
    const parts = path.split('/');
    const folder = parts[parts.length - 2];
    const file = parts[parts.length - 1];
    const domain = FOLDER_DOMAIN[folder];
    if (!domain) continue;
    const m = file.match(/^第([一二三四五])章/);
    const index = m ? CN_NUM[m[1]] : 0;
    const { title, fullTitle, body } = parseBody(raw);
    all[domain].push({
      domain,
      index,
      chapterNo: index + 1,
      title,
      fullTitle,
      body,
      bond: BONDS[index] ?? 100,
      tier: TIERS[index] ?? '共生',
    });
  }
  for (const k of Object.keys(all)) all[k].sort((a, b) => a.index - b.index);
  return all;
}

const STORIES = build();

export function chaptersOf(domain) {
  return STORIES[domain] || [];
}

export function isUnlocked(chapter, bond) {
  // 全部章节开放阅读（暂不做 bond 门槛）
  return true;
}

// 把正文切成段落数组，供阅读器渲染（场景说明 *...* 整行的做区分）
export function paragraphs(body) {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((text) => {
      const t = text.trim();
      const isScene = t.startsWith('*') && t.endsWith('*') && t.length > 2;
      return { text: isScene ? t.slice(1, -1) : t, isScene };
    });
}

export const STORY_TOTAL = Object.values(STORIES).reduce((n, arr) => n + arr.length, 0);
