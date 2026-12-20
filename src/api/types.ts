/** 任务状态：对应看板三列 */
export type TaskStatus = 'todo' | 'doing' | 'done';

export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  summary?: string;
  createdAt: string;
}

/** 新增任务时提交的载荷（status 决定落到哪一列） */
export interface NewTaskInput {
  title: string;
  description?: string;
  priority: TaskPriority;
  status: TaskStatus;
}

export interface Session {
  token: string;
  user: { id: string; email: string; name: string };
}

export interface AiSuggestion {
  summary: string;
  priority: TaskPriority;
  reason: string;
}
