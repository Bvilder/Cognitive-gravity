import { callback } from './_zhihu.js';

// GET /api/auth-callback?code=...&state=... → 知乎 OAuth 回调
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end();
  }
  return callback(req, res);
}
