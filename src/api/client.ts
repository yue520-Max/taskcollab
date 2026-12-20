/**
 * 统一 API 客户端。
 * 后端地址通过环境变量 VITE_API_BASE 配置：
 *  - 默认：线上 Cloudflare Worker 后端（GitHub Pages 部署时直接用）
 *  - 本地开发：在项目根建 .env，写 VITE_API_BASE=http://localhost:3000
 */
export const API_BASE = (import.meta.env.VITE_API_BASE || 'https://taskcollab-api.linyongqi2023.workers.dev').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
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
    throw new ApiError('无法连接服务器，请检查网络或后端是否已启动', 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `请求失败（${res.status}）`, res.status);
  }
  return data as T;
}
