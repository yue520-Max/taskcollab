import { request } from './client';
import type { AiSuggestion, NewTaskInput, Task, TaskStatus } from './types';

export async function fetchTasks(): Promise<Task[]> {
  return request<Task[]>('/api/tasks');
}

export async function createTask(input: NewTaskInput): Promise<Task> {
  return request<Task>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateTaskStatus(id: string, status: TaskStatus): Promise<Task> {
  return request<Task>(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function deleteTask(id: string): Promise<void> {
  await request<void>(`/api/tasks/${id}`, { method: 'DELETE' });
}

/** 亮点功能：调用后端 AI 智能摘要与优先级建议 */
export async function suggestTask(title: string, description: string): Promise<AiSuggestion> {
  return request<AiSuggestion>('/api/ai/summarize', {
    method: 'POST',
    body: JSON.stringify({ title, description }),
  });
}
