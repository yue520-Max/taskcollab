/**
 * 统一 API 客户端。
 * - 优先请求线上腾讯云 CloudBase 云函数后端（国内直连，VITE_API_BASE 可覆盖）。
 * - 后端不可达时自动切换到浏览器本地演示模式作为兜底，
 *   看板、登录、团队、任务 CRUD、AI 解析照常可用，数据存在 localStorage。
 */
import { localRequest } from './localStore';

export const API_BASE = (import.meta.env.VITE_API_BASE || 'https://taskcollab-d3gyipaev3a753e68-1529254821.ap-shanghai.app.tcloudbase.com/taskcollab').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let offline = false;
let healthChecked = false;

/** 快速探测后端是否可达（2.5 秒超时），失败则进入离线演示模式 */
async function checkHealth(): Promise<void> {
  if (healthChecked) return;
  healthChecked = true;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
      offline = !res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    offline = true;
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  await checkHealth();
  if (offline) return localRequest<T>(path, options);

  const token = localStorage.getItem('task-board.token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    // 请求途中后端失联，就地切离线模式重试
    offline = true;
    return localRequest<T>(path, options);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `请求失败（${res.status}）`, res.status);
  }
  return data as T;
}
