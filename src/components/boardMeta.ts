import type { TaskPriority, TaskStatus } from '../api/types';

export interface BoardColumnMeta {
  status: TaskStatus;
  title: string;
  hint: string;
}

export const BOARD_COLUMNS: BoardColumnMeta[] = [
  { status: 'todo', title: '待办', hint: '尚未开始的任务' },
  { status: 'doing', title: '进行中', hint: '正在推进的任务' },
  { status: 'done', title: '已完成', hint: '已经收尾的任务' },
];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: '待办',
  doing: '进行中',
  done: '已完成',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: '低',
  medium: '中',
  high: '高',
};
