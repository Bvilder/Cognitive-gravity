import { me } from './_zhihu.js';

// GET /api/auth-me → 当前登录用户（含 configured 状态）
export default function handler(req, res) {
  return me(req, res);
}
