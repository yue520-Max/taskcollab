import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

// 数据文件放在 backend/data/db.json，真实落盘，服务重启后数据仍在。
// 可通过 DATA_FILE 环境变量覆盖（测试时用独立临时文件，避免相互干扰）。
const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const DB_FILE = process.env.DATA_FILE || path.join(DATA_DIR, 'db.json');

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(candidate, 'hex'));
}

export function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function inviteCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function seed() {
  const now = Date.now();
  const demoId = 'u-demo';
  const memberId = 'u-member';
  const teamId = 'team-demo';
  const hours = (h) => new Date(now - h * 3600000).toISOString();
  return {
    users: [
      { id: demoId, email: 'demo@example.com', name: '演示账号（组长）', password: hashPassword('demo1234'), createdAt: hours(72) },
      { id: memberId, email: 'member@example.com', name: '演示组员', password: hashPassword('member123'), createdAt: hours(70) },
    ],
    teams: [
      { id: teamId, name: '演示小组', ownerId: demoId, memberIds: [demoId, memberId], inviteCode: 'DEMO2026', createdAt: hours(72) },
    ],
    tasks: [
      { id: 'seed-1', title: '梳理看板需求边界', description: '确认三列看板的信息层级与交互范围', status: 'todo', priority: 'high', summary: '梳理看板信息层级与交互范围', ownerId: demoId, teamId, assigneeId: demoId, dueDate: hours(-48), createdAt: hours(26) },
      { id: 'seed-2', title: '设计登录页视觉稿', description: '账号密码 + 错误态', status: 'todo', priority: 'medium', summary: '账号密码 + 错误态', ownerId: demoId, teamId, assigneeId: memberId, dueDate: hours(-24), createdAt: hours(12) },
      { id: 'seed-3', title: '搭 Task 接口 mock', description: '定义请求与响应结构', status: 'doing', priority: 'medium', summary: '定义请求与响应结构', ownerId: demoId, teamId, assigneeId: demoId, dueDate: null, createdAt: hours(6) },
      { id: 'seed-4', title: '初始化 Vite 工程', description: 'React 18 + TypeScript', status: 'done', priority: 'low', summary: 'React 18 + TypeScript', ownerId: memberId, teamId, assigneeId: memberId, dueDate: null, createdAt: hours(48) },
    ],
  };
}

// 兼容旧数据结构：补齐 teams / assigneeId / dueDate，不丢已有数据。
function migrate(data) {
  data.users = data.users || [];
  data.teams = data.teams || [];
  data.tasks = data.tasks || [];
  const firstUser = data.users[0];
  if (data.teams.length === 0 && firstUser) {
    data.teams.push({
      id: 'team-default', name: '我的团队', ownerId: firstUser.id,
      memberIds: data.users.map((u) => u.id), inviteCode: inviteCode(),
      createdAt: new Date().toISOString(),
    });
  }
  const defaultTeam = data.teams[0];
  data.tasks.forEach((t) => {
    if (!t.teamId && defaultTeam) t.teamId = defaultTeam.id;
    if (!t.assigneeId) t.assigneeId = t.ownerId;
    if (t.dueDate === undefined) t.dueDate = null;
    if (t.summary === undefined) t.summary = String(t.description || t.title || '').slice(0, 60);
  });
  return data;
}

function load() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return migrate(JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
    }
  } catch (err) {
    console.error('[db] 读取失败，使用种子数据：', err.message);
  }
  const data = migrate(seed());
  save(data);
  return data;
}

function save(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

let state = load();

export function getState() {
  return state;
}

export function persist() {
  save(state);
}
