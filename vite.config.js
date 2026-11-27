import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 纯静态构建：输出到 dist/，base 用相对路径，方便部署到看山工作台 / Vercel / CodeSandbox 子路径
export default defineConfig({
  base: './',
  plugins: [react()],
  // 本地开发代理：前端请求 /api/llm/* → 转发到腾讯云 TokenHub，绕开浏览器 CORS。
  // 仅对 npm run dev 生效；正式部署需改用后端代理（见 aiConfig.js 注释）。
  server: {
    proxy: {
      '/api/llm': {
        target: 'https://tokenhub.tencentmaas.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/llm/, '/v1'),
      },
    },
  },
  build: {
    outDir: 'dist',
    target: 'es2019',
    sourcemap: false,
  },
});
