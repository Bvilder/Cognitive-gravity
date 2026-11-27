# 认知引力坍缩仪 · Cognitive Gravity Collapse

一个**没有聊天对话框**的 AI 陪伴 Demo。它是一个星空引力场模拟器：用鼠标/手指拖拽「认知星球」，配合理智型全息向导「刘看山」的指引，强制把「认知焦虑」坍缩、再弹射成一次「微小行动」。

> 黑客松 20 天 Demo · 纯前端 SPA · 开箱即用 · 无需后端 · PC / 手机双端丝滑

## 技术栈

- **React 18** + **Vite 5**（打包成无后端静态 H5，可直接部署到看山工作台 / Vercel / CodeSandbox）
- **Tailwind CSS 3**（极简深邃科技感 + 响应式）
- **Pixi.js 7**（Canvas 粒子物理：星空、引力坍缩、拖拽吸力/排斥、流星）
- **Pointer Events** 统一鼠标与触摸；`touch-action:none` + `user-select:none` 禁用移动端默认滚动/长按
- AI 逻辑：`analyzeAnxiety` / `fetchZhihuKnowledge`，**真实大模型 API + Mock 兜底** 双通道

## 四阶段状态机

| 阶段 | 代号 | 交互 |
| --- | --- | --- |
| 1 焦虑输入 | `IDLE_INPUT` | 底部输入框投入焦虑文字 → 大模型解析象限负载 JSON |
| 2 引力坍缩 | `COLLAPSING` | 文字碎裂成粒子飞入星球，星球被吸入超载象限、发红抖动 |
| 3 破局弹弓 | `DRAGGING_INTERVENTION` | 拖拽星球挣脱黑洞、拉向空载「行动」象限 → 弹出知乎经验卡片 + 微行动指令 |
| 4 经验流星 | `METEOR_ROUTING` | 完成行动 → 写真实反馈 → 放飞流星，同时收到他人的流星 |

## 响应式与双端

- **PC（≥768px）**：星空全屏，四象限十字分布，微行动卡片为**居中弹窗**。
- **移动端（<768px）**：四象限改为环绕星球的小轨道，星尘粒子减量防掉帧；输入框固定底部并用 `env(safe-area-inset-bottom)` 避让 iPhone 横条；微行动卡片为**底部抽屉 Bottom Sheet**；手指按下星球有「放大发光」反馈。

## 本地运行

```bash
npm install
npm run dev        # 本地开发
npm run build      # 产出 dist/ 静态文件
npm run preview    # 预览构建结果
```

## 接入真实大模型 Hy3（本地开发）

AI 调用层已就绪：`src/logic/aiClient.js`（OpenAI 兼容）+ `src/logic/aiConfig.js`（配置）。

**只需改一个文件** `src/logic/aiConfig.js`：

```js
export const AI_CONFIG = {
  apiKey: '你的Key',                              // ← 粘贴腾讯云 TokenHub 的 key
  baseUrl: 'https://tokenhub.tencentmaas.com/v1', // 境内默认，通常不用改
  model: 'hy3',
  enabled: true,                                  // ← 改成 true 启用真实 AI
  timeout: 12000,
};
```

Key 申请：腾讯云 → TokenHub → API Key 管理。详见 https://cloud.tencent.com/developer/techpedia/2749

**工作方式**：用户说话 → Hy3 按星灵人设判断情绪并直接生成台词（JSON 输出）→ 雕刻星系。任何失败（无 key / 超时 / 网络错误）自动降级到本地关键词 + 模板，用户始终有回应。`enabled:false` 时纯本地、可离线开发。

> ⚠️ **安全**：`aiConfig.js` 里是明文 key，**仅用于本地开发**。切勿 commit，切勿部署到公网——浏览器端任何人都能看到 key。正式上线须改为后端代理转发。

## 关于知乎经验

对话经验目前为本地占位池（`src/logic/companion.js` 的 `EXPERIENCE_POOL`）。接真实经验检索时替换该函数内部即可，返回结构 `{ from, story, takeaway }` 保持不变。

## 目录结构

```
cognitive-gravity/
├── index.html
├── vite.config.js / tailwind.config.js / postcss.config.js
└── src/
    ├── main.jsx / App.jsx          # 入口 + 状态机编排
    ├── index.css                   # 全局样式 / 跨端禁滚动 / 动画
    ├── engine/
    │   └── GravityField.js         # Pixi 引力场引擎（星空/坍缩/拖拽物理/流星）
    ├── logic/
    │   ├── constants.js            # 四象限 + 四阶段 + 刘看山台词
    │   ├── analyzeAnxiety.js       # 大模型解析 + System Prompt + Mock 兜底
    │   └── fetchZhihuKnowledge.js  # 知乎经验卡片 Mock + 他人流星池
    └── components/
        ├── FoxGuide.jsx            # 刘看山广播
        ├── AnxietyInput.jsx        # 焦虑输入框
        ├── KnowledgeCard.jsx       # 微行动卡片（响应式：弹窗/抽屉）
        └── MeteorFeedback.jsx      # 流星反馈
```
