import type { Task, TaskStatus } from '../api/types';
import { PRIORITY_LABELS } from './boardMeta';
import './TaskCard.css';

interface TaskCardProps {
  task: Task;
  onMove: (id: string, status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
}

const FLOW: TaskStatus[] = ['todo', 'doing', 'done'];

function formatDate(iso: string): string {
  const date = new Date(iso);
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
}

function dueInfo(iso: string | null): { text: string; overdue: boolean } | null {
  if (!iso) return null;
  const d = new Date(iso);
  const overdue = d.getTime() < Date.now();
  const text = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { text, overdue };
}

export default function TaskCard({ task, onMove, onEdit, onDelete }: TaskCardProps) {
  const index = FLOW.indexOf(task.status);
  const prev = index > 0 ? FLOW[index - 1] : null;
  const next = index < FLOW.length - 1 ? FLOW[index + 1] : null;
  const due = dueInfo(task.dueDate);

  return (
    <article
      className="task-card"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', task.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
    >
      <div className="task-card__top">
        <span className={`task-card__priority task-card__priority--${task.priority}`}>
          {PRIORITY_LABELS[task.priority]}优先级
        </span>
        <time className="task-card__date" dateTime={task.createdAt}>
          {formatDate(task.createdAt)}
        </time>
      </div>
      <h3 className="task-card__title">{task.title}</h3>
      {task.description ? <p className="task-card__desc">{task.description}</p> : null}
      <div className="task-card__meta">
        <span className="task-card__assignee">负责人：{task.assigneeName || '未指派'}</span>
        {due ? (
          <span className={`task-card__due${due.overdue ? ' task-card__due--overdue' : ''}`}>
            截止：{due.text}{due.overdue ? '（已逾期）' : ''}
          </span>
        ) : null}
      </div>
      <div className="task-card__actions">
        <button
          className="task-card__move"
          type="button"
          disabled={!prev}
          onClick={() => prev && onMove(task.id, prev)}
        >
          ← 回退
        </button>
        <button
          className="task-card__move"
          type="button"
          disabled={!next}
          onClick={() => next && onMove(task.id, next)}
        >
          推进 →
        </button>
        <button className="task-card__move" type="button" onClick={() => onEdit(task)}>
          编辑
        </button>
        <button
          className="task-card__move task-card__move--danger"
          type="button"
          onClick={() => onDelete(task.id)}
        >
          删除
        </button>
      </div>
    </article>
  );
}
