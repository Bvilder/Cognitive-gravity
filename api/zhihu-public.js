import { publicApi } from './_zhihu.js';

// GET /api/zhihu-public?kind=hot&limit=10
// GET /api/zhihu-public?kind=search&query=xxx&limit=5
// GET /api/zhihu-public?kind=global&query=xxx&limit=5
// GET /api/zhihu-public?kind=answer&query=xxx
const ALLOW = new Set(['hot', 'search', 'global', 'answer']);

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end();
  }
  const url = new URL(req.url, 'http://localhost');
  const kind = url.searchParams.get('kind') || '';
  if (!ALLOW.has(kind)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'INVALID_KIND' }));
  }
  const query = {};
  url.searchParams.forEach((v, k) => { if (k !== 'kind') query[k] = v; });
  return publicApi(req, res, kind, query);
}
