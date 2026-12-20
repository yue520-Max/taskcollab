import type { NewTaskInput, Task, TaskStatus } from './types';

const DELAY_MS = 300;

const seed = (): Task[] => [
  {
    id: 'seed-1',
    title: '梳理看板需求边界',
    description: '确认三列看板的信息层级与交互范围',
    status: 'todo',
    priority: 'high',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
  },
  {
    id: 'seed-2',
    title: '设计登录页视觉稿',
    description: '账号密码 + 错误态',
    status: 'todo',
    priority: 'medium',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
  },
  {
    id: 'seed-3',
    title: '搭 Task 接口 mock',
    status: 'doing',
    priority: 'medium',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
  },
  {
    id: 'seed-4',
    title: '初始化 Vite 工程',
    description: 'React 18 + TypeScript',
    status: 'done',
    priority: 'low',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
];

/** 内存 store：刷新页面即重置，替换真实后端时删掉即可 */
let store: Task[] = seed();

function delay<T>(data: T, ms = DELAY_MS): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(data), ms));
}

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function fetchTasks(): Promise<Task[]> {
  return delay(store.map((task) => ({ ...task })));
}

export async function createTask(input: NewTaskInput): Promise<Task> {
  const task: Task = {
    id: createId(),
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    status: input.status,
    priority: input.priority,
    createdAt: new Date().toISOString(),
  };
  store = [task, ...store];
  return delay({ ...task });
}

export async function updateTaskStatus(id: string, status: TaskStatus): Promise<Task> {
  const target = store.find((task) => task.id === id);
  if (!target) {
    throw new Error('任务不存在');
  }
  target.status = status;
  return delay({ ...target });
}
