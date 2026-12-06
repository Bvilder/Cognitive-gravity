'use strict';
// HTTP 云函数（WEB 型）启动入口：把真实 HTTP 请求转成 index.js 的 event 结构，
// 复用 Event 版的全部路由逻辑，不需要 Express 等第三方依赖。

const http = require('http');
const { main } = require('./index.js');

const PORT = Number(process.env.PORT || 9000);

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');

    // 读取请求体（POST logout 不读 body，但保留通用能力）
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1024 * 1024) break;
    }

    const queryStringParameters = {};
    for (const [k, v] of url.searchParams.entries()) {
      queryStringParameters[k] = v;
    }

    const event = {
      path: url.pathname,
      httpMethod: String(req.method || 'GET').toUpperCase(),
      headers: req.headers || {},
      queryStringParameters,
      body,
    };

    const result = await main(event);

    res.writeHead(result.statusCode || 200, result.headers || {});
    res.end(result.body || '');
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'SERVER_ERROR', message: String(e?.message || e) }));
  }
}).listen(PORT, '0.0.0.0', () => {
  console.log(`zhihuApi HTTP server listening on ${PORT}`);
});
