// Cloudflare Worker 版后端：接口契约与 Express 版一致。
// 用 Web Crypto 做密码哈希与 Token 签名，用 KV 做持久化（免费额度）。

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};

const enc = new TextEncoder();
const dec = new TextDecoder();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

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

// PBKDF2 密码哈希（Workers 支持 Web Crypto）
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

// HMAC Token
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

async function readDB(env) {
  const raw = await env.DB.get('data');
  if (raw) return JSON.parse(raw);
  const db = {
    users: [{ id: 'u-demo', email: 'demo@example.com', name: '演示账号',
      password: await hashPassword('demo1234'), createdAt: new Date().toISOString() }],
    tasks: [
      { id: 'seed-1', title: '梳理看板需求边界', description: '确认三列看板的信息层级与交互范围', status: 'todo', priority: 'high', ownerId: 'u-demo', createdAt: new Date().toISOString() },
      { id: 'seed-2', title: '设计登录页视觉稿', description: '账号密码 + 错误态', status: 'todo', priority: 'medium', ownerId: 'u-demo', createdAt: new Date().toISOString() },
      { id: 'seed-3', title: '搭 Task 接口 mock', description: '定义请求与响应结构', status: 'doing', priority: 'medium', ownerId: 'u-demo', createdAt: new Date().toISOString() },
      { id: 'seed-4', title: '初始化 Vite 工程', description: 'React 18 + TypeScript', status: 'done', priority: 'low', ownerId: 'u-demo', createdAt: new Date().toISOString() },
    ],
  };
  await env.DB.put('data', JSON.stringify(db));
  return db;
}
function writeDB(env, db) { return env.DB.put('data', JSON.stringify(db)); }

const PUBLIC = (t) => ({ id: t.id, title: t.title, description: t.description, status: t.status,
  priority: t.priority, summary: t.summary, createdAt: t.createdAt });

function summarize(title, description = '') {
  const text = `${title} ${description}`;
  const high = ['紧急', '上线', '故障', '阻塞', '截止', '今天', '立即', '事故', '安全', '验收'].filter((w) => text.includes(w));
  const low = ['优化', '建议', '后续', '有空', '可选', '美化', '调研', '梳理'].filter((w) => text.includes(w));
  const priority = high.length ? 'high' : low.length ? 'low' : 'medium';
  const clean = String(description || '').trim();
  const summary = clean ? (clean.length > 60 ? `${clean.slice(0, 60)}…` : clean)
    : `任务「${title}」：${priority === 'high' ? '需优先处理' : priority === 'low' ? '可排期处理' : '按计划推进'}。`;
  const reason = high.length ? `命中紧急词：${high.join('、')}` : low.length ? `命中低优先词：${low.join('、')}` : '未命中特殊关键词，按常规优先级处理';
  return { summary, priority, reason };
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
      const user = { id: `u-${crypto.randomUUID()}`, email: mail,
        name: String(body.name || mail.split('@')[0]).slice(0, 40),
        password: await hashPassword(String(body.password)), createdAt: new Date().toISOString() };
      db.users.push(user); await writeDB(env, db);
      return json({ token: await issueToken(user.id, secret), user: { id: user.id, email: user.email, name: user.name } }, 201);
    }

    const auth = request.headers.get('Authorization') || '';
    const uid = await verifyToken(auth.startsWith('Bearer ') ? auth.slice(7) : '', secret);
    if (!uid) return json({ error: '未登录或登录已过期' }, 401);
    const db = await readDB(env);
    const user = db.users.find((u) => u.id === uid);
    if (!user) return json({ error: '账号不存在' }, 401);

    if (p === '/api/auth/me' && m === 'GET') return json({ id: user.id, email: user.email, name: user.name });
    if (p === '/api/tasks' && m === 'GET') {
      return json(db.tasks.filter((t) => t.ownerId === uid).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(PUBLIC));
    }
    if (p === '/api/tasks' && m === 'POST') {
      if (!body.title || !String(body.title).trim()) return json({ error: '任务标题不能为空' }, 400);
      const task = { id: `t-${crypto.randomUUID()}`, title: String(body.title).trim().slice(0, 200),
        description: String(body.description || '').trim().slice(0, 1000),
        status: ['todo', 'doing', 'done'].includes(body.status) ? body.status : 'todo',
        priority: ['low', 'medium', 'high'].includes(body.priority) ? body.priority : 'medium',
        summary: String(body.description || body.title).trim().slice(0, 60),
        ownerId: uid, createdAt: new Date().toISOString() };
      db.tasks.push(task); await writeDB(env, db);
      return json(PUBLIC(task), 201);
    }
    const taskMatch = p.match(/^\/api\/tasks\/([^/]+)$/);
    if (taskMatch) {
      const id = taskMatch[1];
      const idx = db.tasks.findIndex((t) => t.id === id && t.ownerId === uid);
      if (idx === -1) return json({ error: '任务不存在' }, 404);
      if (m === 'PATCH') {
        if (body.status !== undefined) {
          if (!['todo', 'doing', 'done'].includes(body.status)) return json({ error: '任务状态不合法' }, 400);
          db.tasks[idx].status = body.status;
        }
        if (body.priority !== undefined) {
          if (!['low', 'medium', 'high'].includes(body.priority)) return json({ error: '优先级不合法' }, 400);
          db.tasks[idx].priority = body.priority;
        }
        await writeDB(env, db);
        return json(PUBLIC(db.tasks[idx]));
      }
      if (m === 'DELETE') { db.tasks.splice(idx, 1); await writeDB(env, db); return new Response(null, { status: 204, headers: CORS }); }
    }
    if (p === '/api/ai/summarize' && m === 'POST') {
      if (!body.title || !String(body.title).trim()) return json({ error: '任务标题不能为空' }, 400);
      return json(summarize(String(body.title).trim(), String(body.description || '')));
    }
    return json({ error: '资源不存在（404）' }, 404);
  },
};
