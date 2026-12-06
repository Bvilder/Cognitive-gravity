import { logout } from './_zhihu.js';

// POST /api/auth-logout → 清理会话
export default function handler(req, res) {
  return logout(req, res);
}
