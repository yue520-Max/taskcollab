/**
 * 本地演示模式：当后端不可达时，用浏览器 localStorage 承载全部数据。
 * 数据会持久化（刷新不丢），支持登录、团队、任务 CRUD、AI 解析。
 * 仅用于离线演示；真实多用户协作仍需后端。
 */
import type {
  AiSuggestion, NewTaskInput, ParsedTask, Session, Task, TaskStatus, Team, TaskUpdate,
} from './types';

const KEY = 'task-board.offline-state';
const SHIFT = 8 * 3600000; // 北京时间 UTC+8

interface LocalUser { id: string; email: string; name: string; password: string; }
interface LocalState {
  users: LocalUser[];
  teams: Team[];
  tasks: Task[];
  session: Session | null;
}

function seed(): LocalState {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const users: LocalUser[] = [
    { id: 'u-demo', email: 'demo@example.com', name: '演示账号（组长）', password: 'demo1234' },
    { id: 'u-member', email: 'member@example.com', name: '演示组员', password: 'member123' },
  ];
  const members = [
    { id: 'u-demo', email: 'demo@example.com', name: '演示账号（组长）', role: 'owner' as const },
    { id: 'u-member', email: 'member@example.com', name: '演示组员', role: 'member' as const },
  ];
  return {
    users,
    teams: [{
      id: 'team-demo', name: '演示小组', ownerId: 'u-demo', inviteCode: 'DEMO2026',
      memberCount: 2, createdAt: iso(-72 * 3600000), members,
    }],
    tasks: [
      {
        id: 'seed-1', title: '梳理看板需求边界', description: '确认三列看板的信息层级与交互范围',
        status: 'todo', priority: 'high', summary: '梳理看板信息层级与交互范围',
        teamId: 'team-demo', assigneeId: 'u-demo', assigneeName: '演示账号（组长）',
        dueDate: iso(-48 * 3600000), createdAt: iso(-26 * 3600000),
      },
      {
        id: 'seed-2', title: '设计登录页视觉稿', description: '账号密码 + 错误态',
        status: 'todo', priority: 'medium', summary: '账号密码 + 错误态',
        teamId: 'team-demo', assigneeId: 'u-member', assigneeName: '演示组员',
        dueDate: iso(-24 * 3600000), createdAt: iso(-12 * 3600000),
      },
      {
        id: 'seed-3', title: '搭 Task 接口 mock', description: '定义请求与响应结构',
        status: 'doing', priority: 'medium', summary: '定义请求与响应结构',
        teamId: 'team-demo', assigneeId: 'u-demo', assigneeName: '演示账号（组长）',
        dueDate: null, createdAt: iso(-6 * 3600000),
      },
      {
        id: 'seed-4', title: '初始化 Vite 工程', description: 'React 18 + TypeScript',
        status: 'done', priority: 'low', summary: 'React 18 + TypeScript',
        teamId: 'team-demo', assigneeId: 'u-member', assigneeName: '演示组员',
        dueDate: null, createdAt: iso(-48 * 3600000),
      },
    ],
    session: null,
  };
}

function load(): LocalState {
  let state: LocalState | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = JSON.parse(raw) as LocalState;
  } catch { /* ignore */ }
  if (!state || !Array.isArray(state.teams) || !Array.isArray(state.tasks)) {
    state = seed();
    save(state);
  }
  // 登录态以 localStorage 为准（退出登录时 auth.ts 会清掉它）
  try {
    const raw = localStorage.getItem('task-board.session');
    state.session = raw ? JSON.parse(raw) as Session : null;
  } catch { /* ignore */ }
  return state;
}

function save(state: LocalState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
}

function currentUser(state: LocalState): LocalUser | null {
  const id = state.session?.user.id;
  return state.users.find((u) => u.id === id) || null;
}

function publicTask(state: LocalState, t: Task): Task {
  return { ...t, assigneeName: state.users.find((u) => u.id === t.assigneeId)?.name || '' };
}

function teamView(state: LocalState, t: Team): Team {
  return {
    ...t,
    members: t.members.map((m) => {
      const u = state.users.find((x) => x.id === m.id);
      return { ...m, name: u?.name || m.name, email: u?.email || m.email };
    }),
    memberCount: t.members.length,
  };
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function parseDueDate(text: string): string | null {
  const now = new Date(Date.now() + SHIFT);
  const base = new Date(now);
  base.setUTCHours(18, 0, 0, 0);
  const toISO = (d: Date) => new Date(d.getTime() - SHIFT).toISOString();
  const cn = text.match(/(上午|下午|中午|晚上)?\s*(\d{1,2})\s*点(半|\s*(\d{1,2})\s*分?)?/);
  const colon = text.match(/(\d{1,2})[:：](\d{2})/);
  const apply = (d: Date) => {
    if (colon) d.setUTCHours(Math.min(23, +colon[1]), Math.min(59, +colon[2]), 0, 0);
    else if (cn) {
      let h = +cn[2];
      if ((cn[1] === '下午' || cn[1] === '晚上') && h < 12) h += 12;
      if (cn[1] === '中午' && h < 11) h += 12;
      const m = cn[4] ? +cn[4] : cn[3] === '半' ? 30 : 0;
      d.setUTCHours(Math.min(23, h), Math.min(59, m), 0, 0);
    }
    return toISO(d);
  };
  if (/今天/.test(text)) return apply(new Date(base));
  if (/明天/.test(text)) return apply(new Date(base.getTime() + 86400000));
  if (/后天/.test(text)) return apply(new Date(base.getTime() + 2 * 86400000));
  const n = text.match(/(\d+)\s*天后/);
  if (n) return apply(new Date(base.getTime() + parseInt(n[1], 10) * 86400000));
  const md = text.match(/(\d{1,2})\s*月?[-\/]\s*(\d{1,2})\s*日?/);
  if (md) {
    const d = new Date(base);
    d.setUTCMonth(parseInt(md[1], 10) - 1, parseInt(md[2], 10));
    return apply(d);
  }
  return null;
}

export async function localRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body: Record<string, unknown> = options.body
    ? JSON.parse(String(options.body)) as Record<string, unknown>
    : {};
  const state = load();
  const user = currentUser(state);
  let result: unknown;

  if (path === '/api/auth/login' && method === 'POST') {
    const found = state.users.find(
      (u) => u.email === body.email && u.password === body.password,
    );
    if (!found) throw new Error('邮箱或密码错误');
    state.session = {
      token: `local-${found.id}`,
      user: { id: found.id, email: found.email, name: found.name },
    };
    save(state);
    result = state.session;
  } else if (path === '/api/auth/register' && method === 'POST') {
    const email = String(body.email || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('邮箱格式不正确');
    if (String(body.password || '').length < 6) throw new Error('密码至少 6 位');
    if (state.users.some((u) => u.email === email)) throw new Error('该邮箱已注册');
    const u: LocalUser = { id: uid('u'), email, name: String(body.name || email.split('@')[0]), password: String(body.password) };
    state.users.push(u);
    state.teams.push({
      id: uid('team'), name: `${u.name}的团队`, ownerId: u.id, inviteCode: uid('code').slice(0, 8).toUpperCase(),
      memberCount: 1, createdAt: new Date().toISOString(),
      members: [{ id: u.id, email: u.email, name: u.name, role: 'owner' }],
    });
    state.session = { token: `local-${u.id}`, user: { id: u.id, email: u.email, name: u.name } };
    save(state);
    result = state.session;
  } else if (path === '/api/teams' && method === 'GET') {
    result = state.teams.filter((t) => user && t.members.some((m) => m.id === user.id)).map((t) => teamView(state, t));
  } else if (path === '/api/teams' && method === 'POST') {
    if (!user) throw new Error('请先登录');
    const t: Team = {
      id: uid('team'), name: String(body.name || '新团队'), ownerId: user.id,
      inviteCode: uid('code').slice(0, 8).toUpperCase(), memberCount: 1,
      createdAt: new Date().toISOString(),
      members: [{ id: user.id, email: user.email, name: user.name, role: 'owner' }],
    };
    state.teams.push(t);
    save(state);
    result = teamView(state, t);
  } else if (path === '/api/teams/join' && method === 'POST') {
    if (!user) throw new Error('请先登录');
    const t = state.teams.find((x) => x.inviteCode === String(body.code || '').toUpperCase());
    if (!t) throw new Error('邀请码无效');
    if (!t.members.some((m) => m.id === user.id)) {
      t.members.push({ id: user.id, email: user.email, name: user.name, role: 'member' });
      save(state);
    }
    result = teamView(state, t);
  } else if (/^\/api\/teams\/[^/]+\/members$/.test(path) && method === 'POST') {
    const team = state.teams.find((t) => t.id === path.split('/')[3]);
    if (!team) throw new Error('团队不存在');
    const email = String(body.email || '');
    let u = state.users.find((x) => x.email === email);
    if (!u) { u = { id: uid('u'), email, name: email.split('@')[0], password: uid('p') }; state.users.push(u); }
    if (!team.members.some((m) => m.id === u!.id)) {
      team.members.push({ id: u.id, email: u.email, name: u.name, role: 'member' });
      save(state);
    }
    result = teamView(state, team);
  } else if (/^\/api\/teams\/[^/]+\/members\/[^/]+$/.test(path) && method === 'DELETE') {
    const team = state.teams.find((t) => t.id === path.split('/')[3]);
    if (!team) throw new Error('团队不存在');
    const target = path.split('/')[5];
    team.members = team.members.filter((m) => m.id !== target);
    state.tasks = state.tasks.filter((t) => !(t.teamId === team.id && t.assigneeId === target));
    save(state);
    result = teamView(state, team);
  } else if (path.startsWith('/api/tasks') && method === 'GET') {
    const teamId = new URLSearchParams(path.split('?')[1] || '').get('teamId');
    const allowed = state.teams.filter((t) => user && t.members.some((m) => m.id === user.id)).map((t) => t.id);
    let tasks = state.tasks.filter((t) => allowed.includes(t.teamId) && (!teamId || t.teamId === teamId));
    tasks = tasks.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    result = tasks.map((t) => publicTask(state, t));
  } else if (path === '/api/tasks' && method === 'POST') {
    if (!user) throw new Error('请先登录');
    const input = body as unknown as NewTaskInput;
    const team = state.teams.find((t) => t.id === input.teamId);
    if (!team || !team.members.some((m) => m.id === user.id)) throw new Error('请先选择你所在的团队');
    if (!String(input.title || '').trim()) throw new Error('任务标题不能为空');
    const assigneeId = team.members.some((m) => m.id === input.assigneeId) ? input.assigneeId! : user.id;
    const t: Task = {
      id: uid('t'), title: String(input.title).trim(), description: String(input.description || ''),
      status: (input.status || 'todo') as TaskStatus, priority: input.priority || 'medium',
      summary: String(input.description || input.title).slice(0, 60), teamId: team.id,
      assigneeId, assigneeName: '', dueDate: input.dueDate || null, createdAt: new Date().toISOString(),
    };
    state.tasks.push(t);
    save(state);
    result = publicTask(state, t);
  } else if (path === '/api/tasks/batch' && method === 'POST') {
    if (!user) throw new Error('请先登录');
    const items = (body.items || []) as NewTaskInput[];
    const created = items.map((input): Task => {
      const t: Task = {
        id: uid('t'), title: String(input.title || '').trim(), description: String(input.description || ''),
        status: (input.status || 'todo') as TaskStatus, priority: input.priority || 'medium',
        summary: String(input.description || input.title || '').slice(0, 60), teamId: input.teamId,
        assigneeId: input.assigneeId || user.id, assigneeName: '', dueDate: input.dueDate || null,
        createdAt: new Date().toISOString(),
      };
      return t;
    });
    state.tasks.push(...created);
    save(state);
    result = created.map((t) => publicTask(state, t));
  } else if (/^\/api\/tasks\/[^/]+$/.test(path) && method === 'PATCH') {
    const id = path.split('/')[3];
    const t = state.tasks.find((x) => x.id === id);
    if (!t) throw new Error('任务不存在');
    const update = body as TaskUpdate;
    Object.assign(t, update);
    save(state);
    result = publicTask(state, t);
  } else if (/^\/api\/tasks\/[^/]+$/.test(path) && method === 'DELETE') {
    const id = path.split('/')[3];
    state.tasks = state.tasks.filter((t) => t.id !== id);
    save(state);
    result = undefined;
  } else if (path === '/api/ai/summarize' && method === 'POST') {
    const title = String(body.title || '');
    const desc = String(body.description || '');
    const high = /紧急|重要|尽快|今天|截止|bug|故障/i.test(title + desc);
    const suggestion: AiSuggestion = {
      summary: (desc || title).slice(0, 60),
      priority: high ? 'high' : 'medium',
      reason: high ? '含紧急关键词，建议高优先级' : '常规任务，建议中等优先级',
    };
    result = suggestion;
  } else if (path === '/api/ai/parse' && method === 'POST') {
    const text = String(body.text || '');
    const team = state.teams.find((t) => t.id === body.teamId);
    const lines = text.split(/[\n；;]+/).map((s) => s.trim()).filter(Boolean);
    const parsed: ParsedTask[] = lines.slice(0, 12).map((line) => {
      const clean = line.replace(/^[\d.、)\]]+\s*/, '');
      const mention = clean.match(/@([\u4e00-\u9fa5A-Za-z0-9_-]{1,12})/);
      const named = team?.members.find((m) => clean.includes(m.name));
      const member = named || team?.members.find((m) => m.name === mention?.[1]);
      const dueDate = parseDueDate(clean);
      const priority: 'low' | 'medium' | 'high' = /紧急|重要|尽快|高优/i.test(clean)
        ? 'high' : /低优|有空/i.test(clean) ? 'low' : 'medium';
      const title = clean
        .replace(/@[\u4e00-\u9fa5A-Za-z0-9_-]{1,12}/g, '')
        .replace(/(今天|明天|后天|\d+天后|\d{1,2}月\d{1,2}日|\d{1,2}[:：]\d{2}|\d{1,2}\s*点(半)?)/g, '')
        .trim() || clean;
      return {
        title: title.slice(0, 80), description: clean.slice(0, 200),
        assigneeName: member?.name || mention?.[1] || '', assigneeId: member?.id,
        dueDate, priority, status: 'todo' as TaskStatus,
      };
    });
    result = { tasks: parsed };
  } else if (method === 'GET' || method === 'POST' || method === 'PATCH' || method === 'DELETE') {
    result = undefined;
  } else {
    throw new Error(`离线模式不支持该操作：${method} ${path}`);
  }

  await Promise.resolve();
  return result as T;
}
