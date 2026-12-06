import { userData } from './_zhihu.js';

// GET /api/zhihu-user?endpoint=contents&ContentType=all&Limit=20
// GET /api/zhihu-user?endpoint=favorites/recent&Limit=20
// endpoint 白名单，防止被当作任意 URL 代理
const ALLOW = new Set([
  'contents',
  'followees',
  'favorites/recent',
  'favorites/lists',
  'favorites/items',
]);

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end();
  }
  const url = new URL(req.url, 'http://localhost');
  const endpoint = url.searchParams.get('endpoint') || '';
  if (!ALLOW.has(endpoint)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'INVALID_ENDPOINT' }));
  }
  const query = {};
  url.searchParams.forEach((v, k) => { if (k !== 'endpoint') query[k] = v; });
  return userData(req, res, endpoint, query);
}
