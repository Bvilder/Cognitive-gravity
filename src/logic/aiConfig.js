// =============================================================
// aiConfig.js —— AI 接入配置
//
// 混元 Hy3 走腾讯云 TokenHub（OpenAI 兼容协议）。
// 申请方式：腾讯云 → TokenHub → API Key 管理 → 创建密钥。
// 文档：https://cloud.tencent.com/developer/techpedia/2749
//
// 【重要】key 不写进代码，从本地 .env.local 读取（该文件已被 gitignore）：
//   - 复制 .env.example 为 .env.local，填入 VITE_AI_KEY=你的key
//   - 不配置则 enabled 自动关闭，走本地兜底，Demo 照常跑通
//   - 正式上线请改成后端代理转发，避免浏览器端暴露 key
// =============================================================

const envKey = (import.meta.env.VITE_AI_KEY || '').trim();

export const AI_CONFIG = {
  // ① key 从 .env.local 读取，不进代码仓库
  apiKey: envKey,

  // ② 端点。境内用 tokenhub，境外用 tokenhub-intl，通常不用改
  baseUrl: 'https://tokenhub.tencentmaas.com/v1',

  // ③ 模型名。TokenHub 上的模型 ID（deepseek-flash 速度快、支持 JSON 输出）
  model: 'deepseek/deepseek-flash',

  // ④ 是否启用真实 AI：有 key 才启用，没有就走本地兜底
  enabled: !!envKey,

  // 单次请求超时（毫秒）。关思考后通常 2-4s；给 10s，超时后由 aiClient 重试，
  // 仍失败才走诚实兜底（不再用接不上前文的模板台词）。
  timeout: 10000,
};

// 是否已配置好可以发起真实请求
export function aiReady() {
  return AI_CONFIG.enabled && !!AI_CONFIG.apiKey.trim();
}
