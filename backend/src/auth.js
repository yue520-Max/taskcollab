import crypto from 'node:crypto';
import { getState } from './db.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
const TOKEN_TTL = 24 * 60 * 60 * 1000; // 24 小时

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function issueToken(user) {
  return sign({ uid: user.id, exp: Date.now() + TOKEN_TTL });
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig !== expect) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (payload.exp < Date.now()) return null;
    return payload.uid;
  } catch {
    return null;
  }
}

/** 登录守卫：解析 Bearer Token，把 userId 挂到 req 上 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const uid = verifyToken(token);
  if (!uid) {
    return res.status(401).json({ error: '未登录或登录已过期' });
  }
  const user = getState().users.find((u) => u.id === uid);
  if (!user) {
    return res.status(401).json({ error: '账号不存在' });
  }
  req.userId = uid;
  req.user = { id: user.id, email: user.email, name: user.name };
  next();
}
