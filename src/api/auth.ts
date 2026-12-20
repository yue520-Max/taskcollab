import type { Session } from './types';

const STORAGE_KEY = 'task-board.session';
const DELAY_MS = 400;

function delay(ms = DELAY_MS) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 模拟登录接口：任意非空账号密码均通过。
 * 对接真实后端时，把这里替换成 POST /api/login。
 */
export async function login(username: string, password: string): Promise<Session> {
  await delay();
  if (!username.trim() || !password.trim()) {
    throw new Error('请输入账号和密码');
  }
  const session: Session = {
    token: `mock-token-${Date.now()}`,
    username: username.trim(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function logout(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/** 读取本地会话，解析失败视为未登录 */
export function getSession(): Session | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Session;
    return parsed.token ? parsed : null;
  } catch {
    return null;
  }
}
