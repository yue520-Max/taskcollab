import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { NewTaskInput, Task, TaskPriority, TaskStatus, TeamMember } from '../api/types';
import { suggestTask } from '../api/tasks';
import { BOARD_COLUMNS, PRIORITY_LABELS, STATUS_LABELS } from './boardMeta';
import './NewTaskModal.css';

interface NewTaskModalProps {
  defaultStatus: TaskStatus;
  teamId: string;
  members: TeamMember[];
  currentUserId: string;
  editing?: Task | null;
  onClose: () => void;
  onSave: (input: NewTaskInput) => Promise<void>;
}

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function NewTaskModal({
  defaultStatus, teamId, members, currentUserId, editing, onClose, onSave,
}: NewTaskModalProps) {
  const [title, setTitle] = useState(editing?.title || '');
  const [description, setDescription] = useState(editing?.description || '');
  const [priority, setPriority] = useState<TaskPriority>(editing?.priority || 'medium');
  const [status, setStatus] = useState<TaskStatus>(editing?.status || defaultStatus);
  const [assigneeId, setAssigneeId] = useState(editing?.assigneeId || currentUserId);
  const [dueDate, setDueDate] = useState(toLocalInput(editing?.dueDate || null));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [aiHint, setAiHint] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleAiSuggest() {
    if (!title.trim()) {
      setError('请先填写标题，再让 AI 给出建议');
      titleRef.current?.focus();
      return;
    }
    setAiLoading(true);
    setError('');
    try {
      const result = await suggestTask(title, description);
      setPriority(result.priority);
      if (!description.trim()) setDescription(result.summary);
      setAiHint(`AI 建议：${PRIORITY_LABELS[result.priority]}优先级 · ${result.reason}`);
    } catch (err) {
      setAiHint('');
      setError(err instanceof Error ? err.message : 'AI 建议获取失败');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setError('任务标题不能为空');
      titleRef.current?.focus();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSave({
        title, description, priority, status, teamId, assigneeId,
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败，请重试');
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal__header">
          <div>
            <h2 className="modal__title" id="task-modal-title">
              {editing ? '编辑任务' : '新建任务'}
            </h2>
            <p className="modal__subtitle">填写任务信息，保存后直接进入对应列</p>
          </div>
          <button className="modal__close" type="button" aria-label="关闭" onClick={onClose}>
            ×
          </button>
        </header>

        <form className="modal__form" onSubmit={handleSubmit}>
          <label className="field">
            <span className="field__label">标题 *</span>
            <input
              ref={titleRef}
              className="field__control"
              value={title}
              maxLength={80}
              placeholder="例如：联调任务列表接口"
              onChange={(event) => {
                setTitle(event.target.value);
                if (error) setError('');
              }}
            />
          </label>

          <label className="field">
            <span className="field__label">描述</span>
            <textarea
              className="field__control modal__textarea"
              value={description}
              maxLength={300}
              rows={3}
              placeholder="补充背景、验收标准等（可留空）"
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          <button className="btn btn--ai" type="button" onClick={handleAiSuggest} disabled={aiLoading}>
            {aiLoading ? 'AI 分析中…' : '✦ AI 智能建议（摘要 + 优先级）'}
          </button>
          {aiHint ? <p className="modal__ai-hint">{aiHint}</p> : null}

          <div className="modal__row">
            <label className="field">
              <span className="field__label">优先级</span>
              <select
                className="field__control"
                value={priority}
                onChange={(event) => setPriority(event.target.value as TaskPriority)}
              >
                {(Object.keys(PRIORITY_LABELS) as TaskPriority[]).map((value) => (
                  <option key={value} value={value}>
                    {PRIORITY_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field__label">状态</span>
              <select
                className="field__control"
                value={status}
                onChange={(event) => setStatus(event.target.value as TaskStatus)}
              >
                {BOARD_COLUMNS.map((column) => (
                  <option key={column.status} value={column.status}>
                    {STATUS_LABELS[column.status]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="modal__row">
            <label className="field">
              <span className="field__label">负责人</span>
              <select
                className="field__control"
                value={assigneeId}
                onChange={(event) => setAssigneeId(event.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}{m.id === currentUserId ? '（我）' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field__label">截止时间</span>
              <input
                className="field__control"
                type="datetime-local"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>
          </div>

          {error ? <p className="field__error">{error}</p> : null}

          <footer className="modal__footer">
            <button className="btn" type="button" onClick={onClose} disabled={submitting}>
              取消
            </button>
            <button className="btn btn--primary" type="submit" disabled={submitting}>
              {submitting ? '保存中…' : editing ? '保存修改' : '创建任务'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
