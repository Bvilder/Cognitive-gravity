import { startAuth } from './_zhihu.js';

// GET /api/auth-zhihu → 302 跳转知乎授权页
export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end();
  }
  return startAuth(req, res);
}
