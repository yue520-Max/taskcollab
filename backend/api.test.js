import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './src/app.js';
import { summarize } from './src/routes/ai.js';
import { parseChat } from './src/parse.js';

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

async function firstTeam(base, token) {
  const res = await fetch(`${base}/api/teams`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const teams = await res.json();
  return teams[0];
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

test('团队：注册自动建团队、创建者占用组长角色', async () => {
  await withServer(async (base) => {
    const { token, user } = await register(base, uniqueEmail('team'));
    const team = await firstTeam(base, token);
    assert.ok(team && team.id, '注册后应有一个团队');
    assert.equal(team.members[0].role, 'owner', '创建者应为组长');
    assert.ok(team.inviteCode, '应有邀请码');
  });
});

test('团队：邀请码加入 + 按邮箱邀请成员 + 组长权限', async () => {
  await withServer(async (base) => {
    const leader = await register(base, uniqueEmail('lead'));
    const member = await register(base, uniqueEmail('mem'));
    const team = await firstTeam(base, leader.token);

    const join = await fetch(`${base}/api/teams/join`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${member.token}` },
      body: JSON.stringify({ code: team.inviteCode.toLowerCase() }),
    });
    assert.equal(join.status, 200, '小写邀请码也应能加入');
    const joined = await join.json();
    assert.equal(joined.members.length, 2);

    const invited = await register(base, uniqueEmail('invited'));
    assert.ok(invited.user.email, '注册应返回 email');
    const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${leader.token}` };
    const byEmail = await fetch(`${base}/api/teams/${team.id}/members`, {
      method: 'POST', headers: h,
      body: JSON.stringify({ email: invited.user.email }),
    });
    assert.equal(byEmail.status, 200, '组长按邮箱邀请应成功');
    assert.equal((await byEmail.json()).members.length, 3);

    const forbidden = await fetch(`${base}/api/teams/${team.id}/members`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${member.token}` },
      body: JSON.stringify({ email: invited.user.email }),
    });
    assert.equal(forbidden.status, 403, '组员不应有邀请权限');
  });
});

test('任务 CRUD：负责人、截止时间、完整编辑', async () => {
  await withServer(async (base) => {
    const anon = await fetch(`${base}/api/tasks`);
    assert.equal(anon.status, 401, '未登录访问任务应 401');

    const { token, user } = await register(base, uniqueEmail('t'));
    const team = await firstTeam(base, token);
    const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const created = await fetch(`${base}/api/tasks`, {
      method: 'POST', headers: h,
      body: JSON.stringify({
        title: '紧急：修复线上故障', description: '立即处理', priority: 'high',
        teamId: team.id, assigneeId: user.id, dueDate: '2030-01-01T18:00:00Z',
      }),
    });
    assert.equal(created.status, 201);
    const task = await created.json();
    assert.equal(task.assigneeId, user.id);
    assert.ok(task.dueDate);
    assert.ok(task.assigneeName);

    const edited = await fetch(`${base}/api/tasks/${task.id}`, {
      method: 'PATCH', headers: h,
      body: JSON.stringify({ title: '修复线上故障（已改）', status: 'doing', priority: 'low', dueDate: null }),
    });
    const updated = await edited.json();
    assert.equal(updated.title, '修复线上故障（已改）');
    assert.equal(updated.status, 'doing');
    assert.equal(updated.priority, 'low');
    assert.equal(updated.dueDate, null);

    const del = await fetch(`${base}/api/tasks/${task.id}`, { method: 'DELETE', headers: h });
    assert.equal(del.status, 204);
  });
});

test('批量导入：AI 解析结果一次创建多任务', async () => {
  await withServer(async (base) => {
    const { token } = await register(base, uniqueEmail('batch'));
    const team = await firstTeam(base, token);
    const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const batch = await fetch(`${base}/api/tasks/batch`, {
      method: 'POST', headers: h,
      body: JSON.stringify({ items: [
        { title: '任务一', teamId: team.id, priority: 'high' },
        { title: '任务二', teamId: team.id },
      ] }),
    });
    assert.equal(batch.status, 201);
    const created = await batch.json();
    assert.equal(created.length, 2);
  });
});

test('数据隔离：不同团队账号互不可见任务', async () => {
  await withServer(async (base) => {
    const a = await register(base, uniqueEmail('a'));
    const b = await register(base, uniqueEmail('b'));
    const ha = { 'Content-Type': 'application/json', Authorization: `Bearer ${a.token}` };
    const hb = { 'Content-Type': 'application/json', Authorization: `Bearer ${b.token}` };
    const teamA = await firstTeam(base, a.token);

    const created = await fetch(`${base}/api/tasks`, {
      method: 'POST', headers: ha,
      body: JSON.stringify({ title: 'A 的私密任务', teamId: teamA.id }),
    });
    const task = await created.json();

    const bList = await (await fetch(`${base}/api/tasks`, { headers: hb })).json();
    assert.equal(bList.some((t) => t.id === task.id), false, 'B 不应看到 A 的任务');

    const bDelete = await fetch(`${base}/api/tasks/${task.id}`, { method: 'DELETE', headers: hb });
    assert.equal(bDelete.status, 403, 'B 不应能删除 A 的任务');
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

test('AI 亮点：群聊消息解析出任务、负责人、截止时间', () => {
  const result = parseChat(
    '组长：@小明 明天下午3点前把登录页做完，紧急\n小芳：收到\n@小李 后天完成接口对接',
    [{ id: 'u1', name: '小明' }, { id: 'u2', name: '小李' }],
  );
  assert.ok(result.tasks.length >= 2, '应解析出至少 2 个任务');
  const loginTask = result.tasks.find((t) => t.title.includes('登录页'));
  assert.ok(loginTask, '应含登录页任务');
  assert.equal(loginTask.assigneeName, '小明');
  assert.equal(loginTask.priority, 'high');
  assert.ok(loginTask.dueDate, '应解析出截止时间');
});

test('404：未知接口返回 JSON 错误', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/not-exist`);
    assert.equal(res.status, 404);
    assert.match((await res.json()).error, /404/);
  });
});
