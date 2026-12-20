import { Router } from 'express';
import crypto from 'node:crypto';
import { getState, persist } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();
router.use(requireAuth); // 所有任务接口都要登录

const PUBLIC = (t) => ({
  id: t.id,
  title: t.title,
  description: t.description,
  status: t.status,
  priority: t.priority,
  summary: t.summary,
  createdAt: t.createdAt,
});

// 只看当前账号自己的任务（数据隔离）
router.get('/', (req, res) => {
  const tasks = getState().tasks
    .filter((t) => t.ownerId === req.userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(PUBLIC);
  res.json(tasks);
});

// 新建任务
router.post('/', (req, res) => {
  const { title, description, status, priority } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: '任务标题不能为空' });
  }
  const validStatus = ['todo', 'doing', 'done'];
  const validPriority = ['low', 'medium', 'high'];
  const task = {
    id: `t-${crypto.randomUUID()}`,
    title: String(title).trim().slice(0, 200),
    description: String(description || '').trim().slice(0, 1000),
    status: validStatus.includes(status) ? status : 'todo',
    priority: validPriority.includes(priority) ? priority : 'medium',
    summary: String(description || title).trim().slice(0, 60),
    ownerId: req.userId,
    createdAt: new Date().toISOString(),
  };
  const db = getState();
  db.tasks.push(task);
  persist();
  res.status(201).json(PUBLIC(task));
});

// 更新任务状态（推进/回退），只能改自己的
router.patch('/:id', (req, res) => {
  const { status, priority } = req.body || {};
  const db = getState();
  const task = db.tasks.find((t) => t.id === req.params.id && t.ownerId === req.userId);
  if (!task) {
    return res.status(404).json({ error: '任务不存在' });
  }
  if (status !== undefined) {
    if (!['todo', 'doing', 'done'].includes(status)) {
      return res.status(400).json({ error: '任务状态不合法' });
    }
    task.status = status;
  }
  if (priority !== undefined) {
    if (!['low', 'medium', 'high'].includes(priority)) {
      return res.status(400).json({ error: '优先级不合法' });
    }
    task.priority = priority;
  }
  persist();
  res.json(PUBLIC(task));
});

// 删除任务，只能删自己的
router.delete('/:id', (req, res) => {
  const db = getState();
  const idx = db.tasks.findIndex((t) => t.id === req.params.id && t.ownerId === req.userId);
  if (idx === -1) {
    return res.status(404).json({ error: '任务不存在' });
  }
  db.tasks.splice(idx, 1);
  persist();
  res.status(204).end();
});

export default router;
