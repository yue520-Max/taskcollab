import { Router } from 'express';
import crypto from 'node:crypto';
import { getState, persist, hashPassword, verifyPassword, newId, inviteCode } from '../db.js';
import { issueToken, requireAuth } from '../auth.js';

const router = Router();

// 登录：邮箱 + 密码
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: '请输入邮箱和密码' });
  }
  const user = getState().users.find((u) => u.email === String(email).trim());
  if (!user || !verifyPassword(String(password), user.password)) {
    return res.status(401).json({ error: '邮箱或密码错误' });
  }
  res.json({
    token: issueToken(user),
    user: { id: user.id, email: user.email, name: user.name },
  });
});

// 注册：新账号拥有独立数据空间
router.post('/register', (req, res) => {
  const { email, password, name } = req.body || {};
  const mail = String(email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
    return res.status(400).json({ error: '邮箱格式不正确' });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: '密码至少 6 位' });
  }
  const db = getState();
  if (db.users.some((u) => u.email === mail)) {
    return res.status(409).json({ error: '邮箱已被注册' });
  }
  const user = {
    id: `u-${crypto.randomUUID()}`,
    email: mail,
    name: String(name || mail.split('@')[0]).slice(0, 40),
    password: hashPassword(String(password)),
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  // 注册后自动建一个个人团队，用户即为组长，注册完即可使用看板
  db.teams.push({
    id: newId('team'), name: `${user.name}的团队`, ownerId: user.id,
    memberIds: [user.id], inviteCode: inviteCode(), createdAt: new Date().toISOString(),
  });
  persist();
  res.status(201).json({
    token: issueToken(user),
    user: { id: user.id, email: user.email, name: user.name },
  });
});

// 当前用户信息
router.get('/me', requireAuth, (req, res) => {
  res.json(req.user);
});

export default router;
