// CloudBase 云函数版后端：接口契约与 Express / Worker 版一致。
// 用 Web Crypto 做密码哈希与 Token 签名，用 PostgreSQL 做持久化。
// 核心路由逻辑沿用原 Worker，仅把存储层从 KV 换成 PG 单表单行 JSON。
// 通过 PostgREST HTTP API + API Key 访问 PG（密钥存云函数环境变量）。
const ENV_ID = process.env.CLOUDBASE_ENV || 'taskcollab-d3gyipaev3a753e68';
const API_KEY = process.env.TCB_API_KEY || '__TCB_API_KEY_PLACEHOLDER__';
const REST_BASE = `https://${ENV_ID}.api.tcloudbasegateway.com/v1/rdb/rest`;
const KV_TABLE = 'kv';

// 用 REST API 读写 kv 表（单表单行 JSON）
async function kvSelect() {
  const res = await fetch(`${REST_BASE}/${KV_TABLE}?key=eq.data&select=value`, {
    headers: { 'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error('读取数据库失败: HTTP ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return res.json();
}
async function kvUpsert(value) {
  const res = await fetch(`${REST_BASE}/${KV_TABLE}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ key: 'data', value }),
  });
  if (!res.ok) throw new Error('写入数据库失败: HTTP ' + res.status + ' ' + (await res.text()).slice(0, 200));
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};

const enc = new TextEncoder();
const dec = new TextDecoder();
const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
const uid = () => `u-${crypto.randomUUID()}`;
const newId = (p) => `${p}-${crypto.randomUUID()}`;
const inviteCode = () => [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join('');

function base64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64url(str) {
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function bytesToHex(bytes) {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function hexToBytes(hex) {
  return Uint8Array.from(hex.match(/../g).map((h) => parseInt(h, 16)));
}

async function hashPassword(password, saltHex) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return `${bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`;
}
async function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt] = stored.split(':');
  return (await hashPassword(password, salt)) === stored;
}

async function issueToken(userId, secret) {
  const body = base64url(enc.encode(JSON.stringify({ uid: userId, exp: Date.now() + 86400000 })));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return `${body}.${base64url(new Uint8Array(sig))}`;
}
async function verifyToken(token, secret) {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('HMAC', key, fromBase64url(sig), enc.encode(body));
  if (!ok) return null;
  try {
    const payload = JSON.parse(dec.decode(fromBase64url(body)));
    return payload.exp < Date.now() ? null : payload.uid;
  } catch { return null; }
}

async function seed() {
  const now = Date.now();
  const demoId = 'u-demo';
  const memberId = 'u-member';
  const teamId = 'team-demo';
  const hours = (h) => new Date(now - h * 3600000).toISOString();
  return {
    users: [
      { id: demoId, email: 'demo@example.com', name: '演示账号（组长）', password: await hashPassword('demo1234'), createdAt: hours(72) },
      { id: memberId, email: 'member@example.com', name: '演示组员', password: await hashPassword('member123'), createdAt: hours(70) },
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

function migrate(db) {
  db.users = db.users || [];
  db.teams = db.teams || [];
  db.tasks = db.tasks || [];
  if (db.teams.length === 0 && db.users.length) {
    db.teams.push({ id: 'team-default', name: '我的团队', ownerId: db.users[0].id,
      memberIds: db.users.map((u) => u.id), inviteCode: inviteCode(), createdAt: new Date().toISOString() });
  }
  const t0 = db.teams[0];
  db.tasks.forEach((t) => {
    if (!t.teamId && t0) t.teamId = t0.id;
    if (!t.assigneeId) t.assigneeId = t.ownerId;
    if (t.dueDate === undefined) t.dueDate = null;
  });
  return db;
}

async function readDB(env) {
  const rows = await kvSelect();
  if (Array.isArray(rows) && rows.length && rows[0].value) return migrate(JSON.parse(rows[0].value));
  const seeded = await seed();
  await writeDB(env, seeded);
  return seeded;
}
async function writeDB(env, state) {
  await kvUpsert(JSON.stringify(state));
}

const isMember = (team, u) => team && team.memberIds.includes(u);
const isOwner = (team, u) => team && team.ownerId === u;

function teamView(team, db) {
  return {
    id: team.id, name: team.name, ownerId: team.ownerId, inviteCode: team.inviteCode,
    memberCount: team.memberIds.length, createdAt: team.createdAt,
    members: team.memberIds.map((id) => db.users.find((u) => u.id === id)).filter(Boolean)
      .map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.id === team.ownerId ? 'owner' : 'member' })),
  };
}

function PUBLIC(db, t) {
  const a = db.users.find((u) => u.id === t.assigneeId);
  return { id: t.id, title: t.title, description: t.description, status: t.status, priority: t.priority,
    summary: t.summary, teamId: t.teamId, assigneeId: t.assigneeId, assigneeName: a ? a.name : '',
    dueDate: t.dueDate || null, createdAt: t.createdAt };
}

function validDueDate(value) {
  if (value === null || value === '' || value === undefined) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? false : d.toISOString();
}

function readable(db, task, u) {
  if (task.ownerId === u) return true;
  const team = db.teams.find((t) => t.id === task.teamId);
  return team && team.memberIds.includes(u);
}

// ---------- 群聊解析（与 Express parse.js 一致） ----------
const HIGH = ['紧急', '上线', '故障', '阻塞', '今天', '立即', '事故', '安全', '验收', '尽快', '马上'];
const LOW = ['优化', '建议', '后续', '有空', '可选', '美化', '调研', '梳理'];
const ACTIONS = ['做', '完成', '搞定', '负责', '处理', '写', '设计', '开发', '梳理', '整理', '对接', '修复', '上线', '优化', '准备', '提交', '验收', '调研', '搭建', '部署'];
function detectPriority(text) {
  if (HIGH.some((w) => text.includes(w))) return 'high';
  if (LOW.some((w) => text.includes(w))) return 'low';
  return 'medium';
}
function detectDueDate(text, now = Date.now()) {
  const SHIFT = 8 * 3600000;
  const toISO = (d) => new Date(d.getTime() - SHIFT).toISOString();
  const base = new Date(now + SHIFT); base.setUTCHours(18, 0, 0, 0);
  const colonTime = text.match(/(\d{1,2})[:：](\d{2})/);
  const chineseTime = text.match(/(上午|下午|中午|晚上)?\s*(\d{1,2})\s*点(半|\s*(\d{1,2})\s*分?)?/);
  const applyTime = (d) => {
    if (colonTime) { d.setUTCHours(Math.min(23, +colonTime[1]), Math.min(59, +colonTime[2]), 0, 0); }
    else if (chineseTime) {
      let hh = +chineseTime[2];
      const period = chineseTime[1];
      if ((period === '下午' || period === '晚上') && hh < 12) hh += 12;
      if (period === '中午' && hh < 11) hh += 12;
      const mm = chineseTime[4] ? +chineseTime[4] : chineseTime[3] === '半' ? 30 : 0;
      d.setUTCHours(Math.min(23, hh), Math.min(59, mm), 0, 0);
    }
    return toISO(d);
  };
  if (/今天/.test(text)) return applyTime(new Date(base));
  if (/明天/.test(text)) return applyTime(new Date(base.getTime() + 86400000));
  if (/后天/.test(text)) return applyTime(new Date(base.getTime() + 2 * 86400000));
  const after = text.match(/(\d+)\s*天后/);
  if (after) { const d = new Date(base); d.setUTCDate(d.getUTCDate() + +after[1]); return toISO(d); }
  const md = text.match(/(\d{1,2})\s*月?[-\/]\s*(\d{1,2})\s*日?/);
  if (md) { const d = new Date(base); d.setUTCMonth(+md[1] - 1, +md[2]); return applyTime(d); }
  return null;
}
function detectAssignee(text, members = []) {
  const at = text.match(/@([\u4e00-\u9fa5A-Za-z0-9_]{1,20})/);
  if (at) {
    const name = at[1];
    const hit = members.find((m) => m.name === name || m.name.includes(name) || name.includes(m.name));
    if (hit) return hit;
  }
  for (const m of members) if (m.name && m.name.length >= 2 && text.includes(m.name)) return m;
  return null;
}
function parseChat(text, members = []) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/^\s*\[?\d{1,2}[:：]\d{2}\]?\s*/, '').trim()).filter(Boolean);
  const tasks = [];
  for (const line of lines) {
    if (/^(好的|收到|ok|okay|嗯|哈哈|谢谢|辛苦了|在吗|稍等)[,，。!！~\s]*$/i.test(line)) continue;
    const linePriority = detectPriority(line);
    const lineDue = detectDueDate(line);
    const parts = line.split(/[,，;；、]+/).map((s) => s.trim()).filter((s) => s.length >= 4);
    for (const part of parts) {
      if (!ACTIONS.some((a) => part.includes(a))) continue;
      const assignee = detectAssignee(part, members) || detectAssignee(line, members);
      let title = part.replace(/@[\u4e00-\u9fa5A-Za-z0-9_]{1,20}/g, '')
        .replace(/^(麻烦|请|帮忙|帮我|记得|需要|要|先|尽快|马上|今天|明天|后天|紧急|优先)+/g, '')
        .replace(/(今天|明天|后天|\d+\s*天后|\d{1,2}月\d{1,2}日?)/g, '')
        .replace(/(上午|下午|中午|晚上)?\s*\d{1,2}\s*[点:：]\s*\d{0,2}\s*分?\s*(前|之前|左右)?/g, '')
        .trim().slice(0, 60);
      if (!title) continue;
      const partPriority = detectPriority(part);
      tasks.push({ title, description: part.slice(0, 200), assigneeName: assignee ? assignee.name : '',
        dueDate: detectDueDate(part) || lineDue,
        priority: partPriority !== 'medium' ? partPriority : linePriority, status: 'todo' });
    }
  }
  return { tasks: tasks.slice(0, 20) };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    const p = url.pathname;
    const m = request.method;
    const secret = env.JWT_SECRET || 'dev-only-secret-change-me';
    const body = m === 'GET' || m === 'DELETE' ? {} : await request.json().catch(() => ({}));

    if (p === '/health' && m === 'GET') return json({ status: 'ok' });

    if (p === '/api/auth/login' && m === 'POST') {
      const db = await readDB(env);
      const user = db.users.find((u) => u.email === String(body.email || '').trim());
      if (!user || !await verifyPassword(String(body.password || ''), user.password)) return json({ error: '邮箱或密码错误' }, 401);
      return json({ token: await issueToken(user.id, secret), user: { id: user.id, email: user.email, name: user.name } });
    }
    if (p === '/api/auth/register' && m === 'POST') {
      const mail = String(body.email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return json({ error: '邮箱格式不正确' }, 400);
      if (!body.password || String(body.password).length < 6) return json({ error: '密码至少 6 位' }, 400);
      const db = await readDB(env);
      if (db.users.some((u) => u.email === mail)) return json({ error: '邮箱已被注册' }, 409);
      const uname = String(body.name || mail.split('@')[0]).slice(0, 40);
      const user = { id: uid(), email: mail, name: uname,
        password: await hashPassword(String(body.password)), createdAt: new Date().toISOString() };
      db.users.push(user);
      db.teams.push({ id: newId('team'), name: `${uname}的团队`, ownerId: user.id,
        memberIds: [user.id], inviteCode: inviteCode(), createdAt: new Date().toISOString() });
      await writeDB(env, db);
      return json({ token: await issueToken(user.id, secret), user: { id: user.id, email: user.email, name: user.name } }, 201);
    }

    const auth = request.headers.get('Authorization') || '';
    const me = await verifyToken(auth.startsWith('Bearer ') ? auth.slice(7) : '', secret);
    if (!me) return json({ error: '未登录或登录已过期' }, 401);
    const db = await readDB(env);
    const user = db.users.find((u) => u.id === me);
    if (!user) return json({ error: '账号不存在' }, 401);

    if (p === '/api/auth/me' && m === 'GET') return json({ id: user.id, email: user.email, name: user.name });

    // ---------- 团队 ----------
    if (p === '/api/teams' && m === 'GET') {
      return json(db.teams.filter((t) => isMember(t, me)).map((t) => teamView(t, db)));
    }
    if (p === '/api/teams' && m === 'POST') {
      const name = String(body.name || '').trim().slice(0, 40);
      if (!name) return json({ error: '团队名称不能为空' }, 400);
      const team = { id: newId('team'), name, ownerId: me, memberIds: [me], inviteCode: inviteCode(), createdAt: new Date().toISOString() };
      db.teams.push(team); await writeDB(env, db);
      return json(teamView(team, db), 201);
    }
    if (p === '/api/teams/join' && m === 'POST') {
      const code = String(body.code || '').trim().toUpperCase();
      if (!code) return json({ error: '请输入邀请码' }, 400);
      const team = db.teams.find((t) => t.inviteCode === code);
      if (!team) return json({ error: '邀请码无效' }, 404);
      if (!isMember(team, me)) team.memberIds.push(me);
      await writeDB(env, db);
      return json(teamView(team, db));
    }
    let match;
    if ((match = p.match(/^\/api\/teams\/([^/]+)\/members$/)) && m === 'POST') {
      const team = db.teams.find((t) => t.id === match[1]);
      if (!team) return json({ error: '团队不存在' }, 404);
      if (!isOwner(team, me)) return json({ error: '仅组长可邀请成员' }, 403);
      const email = String(body.email || '').trim();
      const target = db.users.find((u) => u.email === email);
      if (!target) return json({ error: '该邮箱尚未注册，请对方先注册后再邀请' }, 404);
      if (!isMember(team, target.id)) team.memberIds.push(target.id);
      await writeDB(env, db);
      return json(teamView(team, db));
    }
    if ((match = p.match(/^\/api\/teams\/([^/]+)\/members\/([^/]+)$/)) && m === 'DELETE') {
      const team = db.teams.find((t) => t.id === match[1]);
      if (!team) return json({ error: '团队不存在' }, 404);
      if (!isOwner(team, me)) return json({ error: '仅组长可移除成员' }, 403);
      if (match[2] === team.ownerId) return json({ error: '不能移除组长' }, 400);
      team.memberIds = team.memberIds.filter((id) => id !== match[2]);
      await writeDB(env, db);
      return json(teamView(team, db));
    }

    // ---------- 任务 ----------
    if (p === '/api/tasks' && m === 'GET') {
      let tasks = db.tasks.filter((t) => readable(db, t, me));
      if (url.searchParams.get('teamId')) tasks = tasks.filter((t) => t.teamId === url.searchParams.get('teamId'));
      tasks.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return json(tasks.map((t) => PUBLIC(db, t)));
    }
    if (p === '/api/tasks' && m === 'POST') {
      if (!body.title || !String(body.title).trim()) return json({ error: '任务标题不能为空' }, 400);
      const team = db.teams.find((t) => t.id === body.teamId && isMember(t, me));
      if (!team) return json({ error: '请先选择一个你所在的团队' }, 403);
      const due = validDueDate(body.dueDate);
      if (due === false) return json({ error: '截止时间格式不正确' }, 400);
      const assignee = team.memberIds.includes(body.assigneeId) ? body.assigneeId : me;
      const task = { id: newId('t'), title: String(body.title).trim().slice(0, 200),
        description: String(body.description || '').trim().slice(0, 1000),
        status: STATUSES.includes(body.status) ? body.status : 'todo',
        priority: PRIORITIES.includes(body.priority) ? body.priority : 'medium',
        summary: String(body.description || body.title).trim().slice(0, 60),
        ownerId: me, teamId: team.id, assigneeId: assignee, dueDate: due, createdAt: new Date().toISOString() };
      db.tasks.push(task); await writeDB(env, db);
      return json(PUBLIC(db, task), 201);
    }
    if (p === '/api/tasks/batch' && m === 'POST') {
      const items = body.items;
      if (!Array.isArray(items) || !items.length) return json({ error: '没有可导入的任务' }, 400);
      const created = [];
      for (const item of items) {
        const team = db.teams.find((t) => t.id === item.teamId && isMember(t, me));
        if (!item.title || !String(item.title).trim() || !team) continue;
        const assignee = team.memberIds.includes(item.assigneeId) ? item.assigneeId : me;
        const due = validDueDate(item.dueDate);
        const task = { id: newId('t'), title: String(item.title).trim().slice(0, 200),
          description: String(item.description || '').trim().slice(0, 1000),
          status: STATUSES.includes(item.status) ? item.status : 'todo',
          priority: PRIORITIES.includes(item.priority) ? item.priority : 'medium',
          summary: String(item.description || item.title).trim().slice(0, 60),
          ownerId: me, teamId: team.id, assigneeId: assignee, dueDate: due === false ? null : due,
          createdAt: new Date().toISOString() };
        db.tasks.push(task); created.push(PUBLIC(db, task));
      }
      await writeDB(env, db);
      return json(created, 201);
    }
    if ((match = p.match(/^\/api\/tasks\/([^/]+)$/))) {
      const task = db.tasks.find((t) => t.id === match[1]);
      if (!task) return json({ error: '任务不存在' }, 404);
      if (!readable(db, task, me)) return json({ error: '无权操作该任务' }, 403);
      if (m === 'PATCH') {
        if (body.title !== undefined) {
          if (!String(body.title).trim()) return json({ error: '任务标题不能为空' }, 400);
          task.title = String(body.title).trim().slice(0, 200);
        }
        if (body.description !== undefined) task.description = String(body.description).trim().slice(0, 1000);
        if (body.status !== undefined) {
          if (!STATUSES.includes(body.status)) return json({ error: '任务状态不合法' }, 400);
          task.status = body.status;
        }
        if (body.priority !== undefined) {
          if (!PRIORITIES.includes(body.priority)) return json({ error: '优先级不合法' }, 400);
          task.priority = body.priority;
        }
        if (body.assigneeId !== undefined) {
          const team = db.teams.find((t) => t.id === task.teamId);
          if (!team || !team.memberIds.includes(body.assigneeId)) return json({ error: '负责人必须是团队成员' }, 400);
          task.assigneeId = body.assigneeId;
        }
        if (body.dueDate !== undefined) {
          const due = validDueDate(body.dueDate);
          if (due === false) return json({ error: '截止时间格式不正确' }, 400);
          task.dueDate = due;
        }
        if (body.title !== undefined || body.description !== undefined) task.summary = String(task.description || task.title).trim().slice(0, 60);
        await writeDB(env, db);
        return json(PUBLIC(db, task));
      }
      if (m === 'DELETE') {
        db.tasks.splice(db.tasks.indexOf(task), 1); await writeDB(env, db);
        return new Response(null, { status: 204, headers: CORS });
      }
    }

    // ---------- AI ----------
    if (p === '/api/ai/summarize' && m === 'POST') {
      if (!body.title || !String(body.title).trim()) return json({ error: '任务标题不能为空' }, 400);
      const text = `${body.title} ${body.description || ''}`;
      const high = ['紧急', '上线', '故障', '阻塞', '截止', '今天', '立即', '事故', '安全', '验收'].filter((w) => text.includes(w));
      const low = ['优化', '建议', '后续', '有空', '可选', '美化', '调研', '梳理'].filter((w) => text.includes(w));
      const priority = high.length ? 'high' : low.length ? 'low' : 'medium';
      const clean = String(body.description || '').trim();
      const summary = clean ? (clean.length > 60 ? `${clean.slice(0, 60)}…` : clean)
        : `任务「${body.title}」：${priority === 'high' ? '需优先处理' : priority === 'low' ? '可排期处理' : '按计划推进'}。`;
      const reason = high.length ? `命中紧急词：${high.join('、')}` : low.length ? `命中低优先词：${low.join('、')}` : '未命中特殊关键词，按常规优先级处理';
      return json({ summary, priority, reason });
    }
    if (p === '/api/ai/parse' && m === 'POST') {
      const text = String(body.text || '');
      if (!text.trim()) return json({ error: '请粘贴群聊消息' }, 400);
      const team = db.teams.find((t) => t.id === body.teamId && isMember(t, me));
      const members = team
        ? team.memberIds.map((id) => db.users.find((u) => u.id === id)).filter(Boolean)
        : [{ id: me, name: user.name }];
      return json(parseChat(text, members));
    }

    return json({ error: '资源不存在（404）' }, 404);
  },
};
