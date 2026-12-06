# 心引力 · Cognitive Gravity

一个把「情绪记录」变成「养一片星空」的 AI 陪伴应用。

你和四个星灵聊天、记录心情，每一句话都会雕刻你的星系：情绪落成恒星，关系长出轨道，习惯点亮星域。不是在用一个工具，是在养一片只属于你的宇宙。

> 知乎黑客松 S3 · 参赛赛道：**AI × 陪伴与交互**（情绪陪伴 Agent / 互动叙事）
> React + Vite · 混元 Hy3 大模型 · 知乎 OAuth + 开放平台 · PC / 手机双端 · 无后端也能跑（本地兜底）

## 它长什么样

主界面是一片会呼吸的活星系，四个星灵沿轨道环绕你的星球，左右滑动切换、点谁就跟谁聊：

| 星灵 | 身份 | 性格与专长 |
| --- | --- | --- |
| **栖**（蓝） | 思绪之灵 | 理性冷静，给学术/工作上的专业判断与建议 |
| **眠**（绿） | 活力之灵 | 像 therapy，听懂身体与情绪，给专业身心意见 |
| **汐**（紫） | 心绪之灵 | 情绪倾听王者，精准说出你没说出口的感受 |
| **焰**（黄） | 热望之灵 | 暴躁霸道总裁，用命令和期限推你把事做完 |

聊得越多，关系值越高，星灵越跟你交心，专属能力也会解锁。

## 主要功能

- **活星系主界面**：原生 Canvas 绘制的星空、星云、恒星与轨道；星球随你的记录不断生长，四星域随关系值亮起。
- **四个星灵对话**：每个星灵有独立人格、说话方式和长期记忆；对话历史持久化，上下文连贯。
- **此刻 · 快速匹配**：回答三个小问题，立刻找到此刻最懂你的星灵。
- **星灵专属能力**（关系值达 25 解锁）：
  - 栖 → 心情日志：一键记录 + 强度 + 专属回应，配「心情星轨」可视化
  - 汐 → 关系星图：记下和某个人的共同时刻，长成一张星图
  - 焰 → 目标与习惯：许愿、拆步骤、打卡复盘
  - 眠 → 慢下来：身体信号记录、睡眠、三个小练习
- **漂流瓶**：投出一句心事，星灵会回信；也能捞到别人的瓶子。
- **我的星球**：四个意象随四星域等级变化——雪漠、溪流、萤火林、山峰；带 Lv1–4 实时预览按钮。
- **心情 quiz / 故事 / 成就**：首次进入的序章引导、四星灵故事书、成就收集。

所有数据存在浏览器 localStorage，设置里「退出」可清空本机数据重新开始。

## 技术栈

- **React 18** + **Vite 5**：纯静态 SPA，构建产物可直接部署到 Vercel / 静态托管
- **Tailwind CSS 3**：深色星空主题，响应式 + 移动端安全区适配
- **Canvas 2D**：`LiveGalaxy.jsx` 手绘星系/星云/粒子，`MyStarPanel.jsx` 手绘四个意象动画
- **Pointer Events**：统一鼠标与触摸；`touch-action:none` 禁用移动端默认滚动/长按，拖拽丝滑
- **Web Audio API**：`sound.js` 合成提示音与漂流瓶音效，无外部资源
- **混元 Hy3**（腾讯云 TokenHub，OpenAI 兼容协议）：真实 AI 按人设生成台词，输出 JSON
- **知乎开放平台**：OAuth 登录 + 用户数据（创作/关注/收藏）+ 热榜/搜索/全网搜索/直答；Serverless 代理，Token 不进前端
- **授权即入驻**：登录后用知乎公开数据初始化四星域强度，星球里带着你真实的知乎痕迹
- **本地兜底**：无 key / 未授权 / 超时 / 拒答 / 网络错误时自动降级到本地台词与模板，用户永远有回应

## 本地运行

```bash
npm install
npm run dev        # 本地开发（默认 5173）
npm run build      # 产出 dist/ 静态文件
npm run preview    # 预览构建结果
```

## 知乎接入（黑客松）

产品已完整接入知乎开放平台的代码骨架。凭证未配置时自动降级为访客模式，所有功能照常可用。

**拿凭证**：黑客松项目创建后，从赛事页面获取 App ID / App Key，并登记回调地址（`https://你的域名/api/auth-callback`）。

**配置环境变量**（服务端，不进前端）：
```
ZHIHU_OAUTH_APP_ID=
ZHIHU_OAUTH_APP_KEY=
ZHIHU_OAUTH_REDIRECT_URI=https://网关域名/api/auth-callback
ZHIHU_ACCESS_SECRET=
ZHIHU_FRONT_URL=https://静态站域名   # 云函数环境变量：回调后跳回的前端
VITE_API_BASE=https://网关域名       # 前端环境变量：CloudBase 网关访问路径
VITE_ZHIHU_LOGIN_ENABLED=true        # 前端开关，凭证就绪后打开
```

**实现的知乎能力**：
- OAuth 登录（`GET openapi.zhihu.com/user`，只拿昵称/头像/介绍）
- 授权即入驻：创作列表、关注、收藏 → 初始化四星域强度
- 漂流瓶回声：热榜、知乎搜索、全网搜索、直答，三层兜底（后端代理 → 宿主注入 → 占位）
- 所有明文 Token 只留在服务端；浏览器只持有用 `ZHIHU_ACCESS_SECRET` 派生的 AES-256-GCM 加密会话密文，无法读取；`uid` 按 int64 无损处理

> 本人全文/评论/统计接口仅限 Access Secret 所属账号，不能代授权用户读取，因此授权用户只取列表与摘要。

**本地联调**：OAuth 回调需公网 HTTPS，建议部署后联调；本地 `npm run dev` 下登录入口默认隐藏。

## 腾讯云 CloudBase 部署

静态网站托管只托管 `dist/`，**不会执行 `api/` 里的 Vercel Function**。要跑真实知乎登录，需把 `cloudfunctions/zhihuApi/` 单独部署为云函数并挂 HTTP 网关。

### 1. 静态网站托管（前端）

在「静态网站托管 → Git 平台部署」选择 `Bvilder/Cognitive-gravity` / `main`，填写：

| 字段 | 值 |
|---|---|
| 项目框架 | 其他 |
| 运行环境 | Node.js 18 |
| 目标目录 | `/` |
| 安装命令 | `npm install` |
| 构建命令 | `npm run build` |
| 输出目录 | `dist` |
| 环境变量 | `VITE_AI_KEY`、`VITE_API_BASE=<网关路径>`、`VITE_ZHIHU_LOGIN_ENABLED=true` |

### 2. 云函数 + HTTP 网关（后端）

1. 新建 **HTTP 云函数（WEB 型）** `zhihuApi`，运行时 Node.js 18。上传 `cloudfunctions/zhihuApi/` 整个目录——必须包含 `scf_bootstrap`（LF 换行、0755）和 `server.js`，缺 `scf_bootstrap` 会报 `entry spec is invalid`。
2. 云函数环境变量填：`ZHIHU_OAUTH_APP_ID`、`ZHIHU_OAUTH_APP_KEY`、`ZHIHU_OAUTH_REDIRECT_URI`、`ZHIHU_FRONT_URL=<静态站域名>`。`ZHIHU_ACCESS_SECRET` 只有需要「授权即入驻」读列表时才填，登录本身不需要。
3. HTTP 网关新建服务，路径 `/api` 指向 `zhihuApi`，**开启路径透传**、关闭身份认证。
4. 把网关访问路径填回静态托管的环境变量 `VITE_API_BASE`，重新部署前端。
5. 知乎后台登记的 `redirect_uri` 必须等于 `ZHIHU_OAUTH_REDIRECT_URI`，且指向网关的 `/api/auth-callback`。

> ⚠️ **域名必须逐字符核对**：环境 ID 中常见的 `d8d2bf105187d5` 容易被误抄成 `d8d2bf105187d5d`（多一个 d）。域名错一个字符，前端会跳到不存在的环境并报 `INVALID_ENV`。以云开发控制台「环境管理」显示的环境 ID 为准。

> 回调 token 放在 URL `#fragment` 中，前端读取后立即清除，不经网关、不进日志。

## 配置 AI（可选）

不配也能跑，会自动走本地兜底。要用真实大模型：

```bash
cp .env.example .env.local
```

编辑 `.env.local`，填入你的腾讯云 TokenHub key：

```
VITE_AI_KEY=sk-你的key
```

本地开发时，`vite.config.js` 会把 `/api/llm/*` 代理到 TokenHub，绕开浏览器 CORS。配置细节见 `src/logic/aiConfig.js`。

> **安全提醒**：key 只放在 `.env.local`（已被 gitignore 忽略），**不要写进源码、不要提交到仓库**。前端暴露的 key 任何人都能看到并盗用；正式上线必须改成后端代理转发，把 key 留在服务器端。
>
> 如果你全局 git 代理连 GitHub 报 `SSL_ERROR_SYSCALL`，可用直连推送：
> `git -c http.proxy= -c https.proxy= push`

## 目录结构

```
cognitive-gravity/
├── index.html
├── vite.config.js / tailwind.config.js / postcss.config.js / vercel.json
├── .env.example                # 环境变量模板（AI key + 知乎 OAuth）
├── api/                        # Vercel Serverless Functions（同源部署备用）
│   ├── _zhihu.js               # 公共模块：会话/授权/数据代理
│   ├── auth-zhihu.js / auth-callback.js / auth-me.js / auth-logout.js
│   └── zhihu-user.js / zhihu-public.js
├── cloudfunctions/
│   └── zhihuApi/               # 腾讯云 CloudBase 云函数（HTTP 网关触发）
│       ├── index.js            # 六个路由 + 加密无状态会话
│       └── package.json
└── src/
    ├── main.jsx / App.jsx      # 入口：初识页 → 活星系主界面
    ├── index.css               # 全局样式、按钮/卡片系统、动画
    ├── pages/
    │   ├── MeetPage.jsx        # 序章：初识与给星球命名
    │   └── GalaxyHomePage.jsx  # 主界面：HUD + 星灵轨道 + Dock + 各面板
    ├── engine/
    │   └── GravityField.js     # 旧版 Pixi 引力场引擎（现主界面已改用 LiveGalaxy）
    ├── components/
    │   ├── LiveGalaxy.jsx      # 活星系背景（Canvas 2D）
    │   ├── SpiritOrbit.jsx     # 四星灵横向轨道
    │   ├── MyStarPanel.jsx     # 我的星球：四意象 Canvas 动画 + Lv 预览
    │   ├── SpiritChatSheet.jsx # 单星灵对话浮层
    │   ├── SpiritAbilityPanel.jsx # 四个专属能力面板（心情日志等）
    │   ├── BottlePanel.jsx     # 漂流瓶
    │   ├── MoodQuizSheet.jsx   # 「此刻」三问匹配
    │   └── ...                 # 引导、故事、练习、休息等组件
    ├── logic/
    │   ├── aiClient.js         # ★ LLM 调用层：人设 prompt / 输出解析 / 重试
    │   ├── aiConfig.js         # AI 配置（key 从环境变量读取）
    │   ├── spirits.js          # 四星灵人设与本地台词
    │   ├── galaxyStore.js / galaxy.js / star.js   # 星系数据与演化
    │   ├── spiritStore.js      # 关系值 / 性格倾向 / 解锁阶段
    │   ├── moodStats.js        # 心情日志统计（心情星轨数据源）
    │   ├── bottleAi.js / bottleStore.js           # 漂流瓶 AI 回信
    │   ├── zhihuAuth.js                          # 知乎登录态 + 授权即入驻映射
    │   ├── zhihuClient.js                        # 知乎四能力（后端代理/宿主注入/占位三层兜底）
    │   ├── companion.js        # 对话编排、AI 失败兜底
    │   └── ...                 # 身体、愿望、关系、练习、成就、记忆等
    └── assets/                 # 星云贴图等
```

## 想改 AI 的说话方式？

只需改 `src/logic/aiClient.js`：

- `PERSONA_PROMPT`：四个星灵的人设、专业眼光、说话方式
- `HUMAN_RULE`：通用铁律（每次要给出什么、篇幅、说人话等）
- `tierHint()`：关系阶段语气
- `memoryHint()`：用户近况如何注入
- `askSpirit()` 里的 `system` 模板：输出 JSON 的格式要求

漂流瓶回信的 prompt 在 `src/logic/bottleAi.js`。AI 失败时的兜底台词在 `src/logic/spirits.js` 和 `src/logic/companion.js`。

## 关于 `世界观/`

`世界观/` 目录是四星灵的故事书与设定文档，不属于运行代码，作为创作素材保留。
