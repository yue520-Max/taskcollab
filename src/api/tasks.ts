import { request } from './client';
import type { AiSuggestion, NewTaskInput, ParsedTask, Task, TaskStatus, TaskUpdate } from './types';

export async function fetchTasks(teamId?: string): Promise<Task[]> {
  const query = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
  return request<Task[]>(`/api/tasks${query}`);
}

export async function createTask(input: NewTaskInput): Promise<Task> {
  return request<Task>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateTask(id: string, update: TaskUpdate): Promise<Task> {
  return request<Task>(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(update),
  });
}

export async function updateTaskStatus(id: string, status: TaskStatus): Promise<Task> {
  return updateTask(id, { status });
}

export async function deleteTask(id: string): Promise<void> {
  await request<void>(`/api/tasks/${id}`, { method: 'DELETE' });
}

export async function createTasksBatch(items: NewTaskInput[]): Promise<Task[]> {
  return request<Task[]>('/api/tasks/batch', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

/** 亮点功能：调用后端 AI 智能摘要与优先级建议 */
export async function suggestTask(title: string, description: string): Promise<AiSuggestion> {
  return request<AiSuggestion>('/api/ai/summarize', {
    method: 'POST',
    body: JSON.stringify({ title, description }),
  });
}

/** 亮点功能：粘贴群聊消息，解析出任务草稿 */
export async function parseChat(text: string, teamId: string): Promise<{ tasks: ParsedTask[] }> {
  return request<{ tasks: ParsedTask[] }>('/api/ai/parse', {
    method: 'POST',
    body: JSON.stringify({ text, teamId }),
  });
}
