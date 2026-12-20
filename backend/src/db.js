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

function seed() {
  const now = Date.now();
  const demoId = 'u-demo';
  const hours = (h) => new Date(now - h * 3600000).toISOString();
  return {
    users: [
      {
        id: demoId,
        email: 'demo@example.com',
        name: '演示账号',
        password: hashPassword('demo1234'),
        createdAt: hours(72),
      },
    ],
    tasks: [
      { id: 'seed-1', title: '梳理看板需求边界', description: '确认三列看板的信息层级与交互范围', status: 'todo', priority: 'high', ownerId: demoId, createdAt: hours(26) },
      { id: 'seed-2', title: '设计登录页视觉稿', description: '账号密码 + 错误态', status: 'todo', priority: 'medium', ownerId: demoId, createdAt: hours(12) },
      { id: 'seed-3', title: '搭 Task 接口 mock', description: '定义请求与响应结构', status: 'doing', priority: 'medium', ownerId: demoId, createdAt: hours(6) },
      { id: 'seed-4', title: '初始化 Vite 工程', description: 'React 18 + TypeScript', status: 'done', priority: 'low', ownerId: demoId, createdAt: hours(48) },
    ],
  };
}

function load() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('[db] 读取失败，使用种子数据：', err.message);
  }
  const data = seed();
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
