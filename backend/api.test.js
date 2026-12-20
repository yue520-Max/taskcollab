import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// 每个测试进程用独立临时数据文件，避免与真实数据或其他测试相互干扰。
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'taskboard-test-'));
process.env.DATA_FILE = path.join(TMP_DIR, 'db.json');
process.env.JWT_SECRET = 'test-secret';

const { createApp } = await import('./src/app.js');
const { summarize } = await import('./src/routes/ai.js');

let seq = 0;
const uniqueEmail = (prefix) => `${prefix}${Date.now()}-${seq++}@test.com`;

async function withServer(fn) {
  const server = createApp().listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function register(base, email) {
  const res = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'test1234', name: '测试用户' }),
  });
  return res.json();
}

test('GET /health 返回 { status: ok }', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  });
});

test('注册 + 登录：错误密码被拒绝', async () => {
  await withServer(async (base) => {
    const email = uniqueEmail('u');
    const reg = await register(base, email);
    assert.ok(reg.token, '注册应返回 token');

    const ok = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'test1234' }),
    });
    assert.equal(ok.status, 200);

    const bad = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'wrongpass' }),
    });
    assert.equal(bad.status, 401);
  });
});

test('任务 CRUD：未登录被拒，登录后增删改查', async () => {
  await withServer(async (base) => {
    const anon = await fetch(`${base}/api/tasks`);
    assert.equal(anon.status, 401, '未登录访问任务应 401');

    const { token } = await register(base, uniqueEmail('t'));
    const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const created = await fetch(`${base}/api/tasks`, {
      method: 'POST', headers: h,
      body: JSON.stringify({ title: '紧急：修复线上故障', description: '立即处理', priority: 'high' }),
    });
    assert.equal(created.status, 201);
    const task = await created.json();
    assert.ok(task.id);

    const list = await (await fetch(`${base}/api/tasks`, { headers: h })).json();
    assert.ok(list.some((t) => t.id === task.id));

    const moved = await fetch(`${base}/api/tasks/${task.id}`, {
      method: 'PATCH', headers: h,
      body: JSON.stringify({ status: 'doing' }),
    });
    assert.equal((await moved.json()).status, 'doing');

    const del = await fetch(`${base}/api/tasks/${task.id}`, { method: 'DELETE', headers: h });
    assert.equal(del.status, 204);
  });
});

test('数据隔离：A 账号看不到 B 账号的任务', async () => {
  await withServer(async (base) => {
    const a = await register(base, uniqueEmail('a'));
    const b = await register(base, uniqueEmail('b'));
    const ha = { 'Content-Type': 'application/json', Authorization: `Bearer ${a.token}` };
    const hb = { 'Content-Type': 'application/json', Authorization: `Bearer ${b.token}` };

    const created = await fetch(`${base}/api/tasks`, {
      method: 'POST', headers: ha, body: JSON.stringify({ title: 'A 的私密任务' }),
    });
    const task = await created.json();

    const bList = await (await fetch(`${base}/api/tasks`, { headers: hb })).json();
    assert.equal(bList.some((t) => t.id === task.id), false, 'B 不应看到 A 的任务');

    const bDelete = await fetch(`${base}/api/tasks/${task.id}`, { method: 'DELETE', headers: hb });
    assert.equal(bDelete.status, 404, 'B 不应能删除 A 的任务');
  });
});

test('AI 亮点：智能摘要与优先级建议', () => {
  const urgent = summarize('线上故障', '立即修复支付阻塞');
  assert.equal(urgent.priority, 'high');
  assert.ok(urgent.summary.length > 0);

  const low = summarize('优化按钮样式', '有空再美化一下');
  assert.equal(low.priority, 'low');

  const normal = summarize('编写测试', '补充单元测试用例');
  assert.equal(normal.priority, 'medium');
});

test('404：未知接口返回 JSON 错误', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/not-exist`);
    assert.equal(res.status, 404);
    assert.match((await res.json()).error, /404/);
  });
});
