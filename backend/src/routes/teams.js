import { Router } from 'express';
import { getState, persist, newId, inviteCode } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();
router.use(requireAuth);

const isMember = (team, uid) => team && team.memberIds.includes(uid);
const isOwner = (team, uid) => team && team.ownerId === uid;

function teamView(team, db) {
  return {
    id: team.id,
    name: team.name,
    ownerId: team.ownerId,
    inviteCode: team.inviteCode,
    role: team.ownerId,
    memberCount: team.memberIds.length,
    createdAt: team.createdAt,
    members: team.memberIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter(Boolean)
      .map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.id === team.ownerId ? 'owner' : 'member' })),
  };
}

// 我所在的团队
router.get('/', (req, res) => {
  const db = getState();
  const teams = db.teams.filter((t) => isMember(t, req.userId)).map((t) => teamView(t, db));
  res.json(teams);
});

// 创建团队：创建者为组长
router.post('/', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 40);
  if (!name) return res.status(400).json({ error: '团队名称不能为空' });
  const db = getState();
  const team = {
    id: newId('team'), name, ownerId: req.userId,
    memberIds: [req.userId], inviteCode: inviteCode(),
    createdAt: new Date().toISOString(),
  };
  db.teams.push(team);
  persist();
  res.status(201).json(teamView(team, db));
});

// 用邀请码加入团队
router.post('/join', (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: '请输入邀请码' });
  const db = getState();
  const team = db.teams.find((t) => t.inviteCode === code);
  if (!team) return res.status(404).json({ error: '邀请码无效' });
  if (!isMember(team, req.userId)) team.memberIds.push(req.userId);
  persist();
  res.json(teamView(team, db));
});

// 按邮箱邀请成员（组长专用）
router.post('/:id/members', (req, res) => {
  const db = getState();
  const team = db.teams.find((t) => t.id === req.params.id);
  if (!team) return res.status(404).json({ error: '团队不存在' });
  if (!isMember(team, req.userId)) return res.status(403).json({ error: '你不是该团队成员' });
  if (!isOwner(team, req.userId)) return res.status(403).json({ error: '仅组长可邀请成员' });
  const email = String(req.body?.email || '').trim();
  const user = db.users.find((u) => u.email === email);
  if (!user) return res.status(404).json({ error: '该邮箱尚未注册，请对方先注册后再邀请' });
  if (!isMember(team, user.id)) team.memberIds.push(user.id);
  persist();
  res.json(teamView(team, db));
});

// 移除成员（组长专用）
router.delete('/:id/members/:userId', (req, res) => {
  const db = getState();
  const team = db.teams.find((t) => t.id === req.params.id);
  if (!team) return res.status(404).json({ error: '团队不存在' });
  if (!isOwner(team, req.userId)) return res.status(403).json({ error: '仅组长可移除成员' });
  if (req.params.userId === team.ownerId) return res.status(400).json({ error: '不能移除组长' });
  team.memberIds = team.memberIds.filter((id) => id !== req.params.userId);
  persist();
  res.json(teamView(team, db));
});

export default router;
