import { Router } from 'express';
import { getState, persist, newId } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();
router.use(requireAuth); // 所有任务接口都要登录

const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

function myTeamIds(db, uid) {
  return db.teams.filter((t) => t.memberIds.includes(uid)).map((t) => t.id);
}

function teamOf(db, teamId) {
  return db.teams.find((t) => t.id === teamId);
}

function readable(db, task, uid) {
  if (task.ownerId === uid) return true;
  const team = teamOf(db, task.teamId);
  return team && team.memberIds.includes(uid);
}

function PUBLIC(db, t) {
  const assignee = db.users.find((u) => u.id === t.assigneeId);
  return {
    id: t.id, title: t.title, description: t.description, status: t.status,
    priority: t.priority, summary: t.summary, teamId: t.teamId,
    assigneeId: t.assigneeId, assigneeName: assignee ? assignee.name : '',
    dueDate: t.dueDate || null, createdAt: t.createdAt,
  };
}

function validDueDate(value) {
  if (value === null || value === '' || value === undefined) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? false : d.toISOString();
}

// 团队成员可见的任务（传 teamId 则只看该团队）
router.get('/', (req, res) => {
  const db = getState();
  const teamIds = myTeamIds(db, req.userId);
  let tasks = db.tasks.filter((t) => readable(db, t, req.userId));
  if (req.query.teamId) tasks = tasks.filter((t) => t.teamId === req.query.teamId);
  tasks = tasks.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json(tasks.map((t) => PUBLIC(db, t)));
});

// 新建任务
router.post('/', (req, res) => {
  const { title, description, status, priority, teamId, assigneeId, dueDate } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: '任务标题不能为空' });
  const db = getState();
  const team = teamOf(db, teamId);
  if (!team || !team.memberIds.includes(req.userId)) {
    return res.status(403).json({ error: '请先选择一个你所在的团队' });
  }
  const due = validDueDate(dueDate);
  if (due === false) return res.status(400).json({ error: '截止时间格式不正确' });
  const assignee = team.memberIds.includes(assigneeId) ? assigneeId : req.userId;
  const task = {
    id: newId('t'), title: String(title).trim().slice(0, 200),
    description: String(description || '').trim().slice(0, 1000),
    status: STATUSES.includes(status) ? status : 'todo',
    priority: PRIORITIES.includes(priority) ? priority : 'medium',
    summary: String(description || title).trim().slice(0, 60),
    ownerId: req.userId, teamId: team.id, assigneeId: assignee,
    dueDate: due, createdAt: new Date().toISOString(),
  };
  db.tasks.push(task);
  persist();
  res.status(201).json(PUBLIC(db, task));
});

// 完整编辑：标题/描述/状态/优先级/负责人/截止时间
router.patch('/:id', (req, res) => {
  const db = getState();
  const task = db.tasks.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: '任务不存在' });
  if (!readable(db, task, req.userId)) return res.status(403).json({ error: '无权操作该任务' });
  const body = req.body || {};

  if (body.title !== undefined) {
    if (!String(body.title).trim()) return res.status(400).json({ error: '任务标题不能为空' });
    task.title = String(body.title).trim().slice(0, 200);
  }
  if (body.description !== undefined) task.description = String(body.description).trim().slice(0, 1000);
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return res.status(400).json({ error: '任务状态不合法' });
    task.status = body.status;
  }
  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(body.priority)) return res.status(400).json({ error: '优先级不合法' });
    task.priority = body.priority;
  }
  if (body.assigneeId !== undefined) {
    const team = teamOf(db, task.teamId);
    if (!team || !team.memberIds.includes(body.assigneeId)) return res.status(400).json({ error: '负责人必须是团队成员' });
    task.assigneeId = body.assigneeId;
  }
  if (body.dueDate !== undefined) {
    const due = validDueDate(body.dueDate);
    if (due === false) return res.status(400).json({ error: '截止时间格式不正确' });
    task.dueDate = due;
  }
  if (body.title !== undefined || body.description !== undefined) {
    task.summary = String(task.description || task.title).trim().slice(0, 60);
  }
  persist();
  res.json(PUBLIC(db, task));
});

// 批量创建（AI 群聊解析结果确认后导入）
router.post('/batch', (req, res) => {
  const items = req.body?.items;
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: '没有可导入的任务' });
  const db = getState();
  const created = [];
  for (const item of items) {
    const team = teamOf(db, item.teamId);
    if (!item.title || !String(item.title).trim() || !team || !team.memberIds.includes(req.userId)) continue;
    const assignee = team.memberIds.includes(item.assigneeId) ? item.assigneeId : req.userId;
    const due = validDueDate(item.dueDate);
    const task = {
      id: newId('t'), title: String(item.title).trim().slice(0, 200),
      description: String(item.description || '').trim().slice(0, 1000),
      status: STATUSES.includes(item.status) ? item.status : 'todo',
      priority: PRIORITIES.includes(item.priority) ? item.priority : 'medium',
      summary: String(item.description || item.title).trim().slice(0, 60),
      ownerId: req.userId, teamId: team.id, assigneeId: assignee,
      dueDate: due === false ? null : due, createdAt: new Date().toISOString(),
    };
    db.tasks.push(task);
    created.push(PUBLIC(db, task));
  }
  persist();
  res.status(201).json(created);
});

// 删除任务
router.delete('/:id', (req, res) => {
  const db = getState();
  const idx = db.tasks.findIndex((t) => t.id === req.params.id);
  const task = db.tasks[idx];
  if (!task) return res.status(404).json({ error: '任务不存在' });
  if (!readable(db, task, req.userId)) return res.status(403).json({ error: '无权操作该任务' });
  db.tasks.splice(idx, 1);
  persist();
  res.status(204).end();
});

export default router;
