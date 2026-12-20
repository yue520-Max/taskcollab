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
  teamId: string;
  assigneeId: string;
  assigneeName: string;
  dueDate: string | null;
  createdAt: string;
}

/** 新增任务时提交的载荷（status 决定落到哪一列） */
export interface NewTaskInput {
  title: string;
  description?: string;
  priority: TaskPriority;
  status: TaskStatus;
  teamId: string;
  assigneeId?: string;
  dueDate?: string | null;
}

/** 编辑任务：所有字段可选 */
export interface TaskUpdate {
  title?: string;
  description?: string;
  priority?: TaskPriority;
  status?: TaskStatus;
  assigneeId?: string;
  dueDate?: string | null;
}

export interface TeamMember {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'member';
}

export interface Team {
  id: string;
  name: string;
  ownerId: string;
  inviteCode: string;
  memberCount: number;
  createdAt: string;
  members: TeamMember[];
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

/** AI 群聊解析出的任务草稿 */
export interface ParsedTask {
  title: string;
  description: string;
  assigneeName: string;
  assigneeId?: string;
  dueDate: string | null;
  priority: TaskPriority;
  status: TaskStatus;
}
