import { useState } from 'react';
import type { ParsedTask, TaskPriority, Team } from '../api/types';
import { parseChat, createTasksBatch } from '../api/tasks';
import './ChatParseModal.css';

interface ChatParseModalProps {
  teams: Team[];
  activeTeam: Team | null;
  onClose: () => void;
  onImported: () => void;
}

const PRIORITY_LABELS: Record<TaskPriority, string> = { high: '高', medium: '中', low: '低' };

function formatDue(iso: string | null): string {
  if (!iso) return '无';
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function ChatParseModal({ teams, activeTeam, onClose, onImported }: ChatParseModalProps) {
  const [text, setText] = useState('');
  const [tasks, setTasks] = useState<ParsedTask[]>([]);
  const [checked, setChecked] = useState<boolean[]>([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  async function handleParse() {
    if (!text.trim()) return setError('请先粘贴群聊消息');
    if (!activeTeam) return setError('请先选择团队');
    setParsing(true); setError('');
    try {
      const result = await parseChat(text, activeTeam.id);
      setTasks(result.tasks);
      setChecked(result.tasks.map(() => true));
      if (!result.tasks.length) setError('没有识别到任务，试试写清楚「谁 + 做什么 + 什么时候」');
    } catch (err) {
      setError(err instanceof Error ? err.message : '解析失败');
    } finally { setParsing(false); }
  }

  async function handleImport() {
    if (!activeTeam) return setError('请先选择团队');
    const selected = tasks.filter((_, i) => checked[i]);
    if (!selected.length) return setError('请至少勾选一个任务');
    setImporting(true); setError('');
    try {
      const team = teams.find((t) => t.id === activeTeam.id) || activeTeam;
      const items = selected.map((t) => {
        const member = team.members.find((m) => m.name === t.assigneeName);
        return {
          title: t.title, description: t.description, priority: t.priority,
          status: t.status, teamId: team.id,
          assigneeId: member?.id, dueDate: t.dueDate,
        };
      });
      await createTasksBatch(items);
      onImported();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入失败');
    } finally { setImporting(false); }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div className="modal modal--wide" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <header className="modal__header">
          <div>
            <h2 className="modal__title">AI 群聊任务解析</h2>
            <p className="modal__subtitle">粘贴群聊消息，自动抽取任务、负责人、截止时间与优先级</p>
          </div>
          <button className="modal__close" type="button" aria-label="关闭" onClick={onClose}>×</button>
        </header>

        <div className="chatparse__body">
          <label className="field">
            <span className="field__label">群聊消息</span>
            <textarea
              className="field__control chatparse__textarea"
              rows={7}
              value={text}
              placeholder={'例如：\n@小明 明天下午3点前把登录页做完，紧急\n@小李 后天完成接口对接\n小芳：收到'}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <button className="btn btn--ai" type="button" onClick={handleParse} disabled={parsing}>
            {parsing ? '解析中…' : '✦ 解析群聊消息'}
          </button>

          {tasks.length > 0 ? (
            <div className="chatparse__result">
              <h3 className="chatparse__result-title">识别到 {tasks.length} 个任务（勾选后导入看板）</h3>
              <ul className="chatparse__list">
                {tasks.map((t, i) => (
                  <li key={i} className="chatparse__item">
                    <input
                      type="checkbox"
                      checked={checked[i]}
                      onChange={(e) => setChecked((prev) => prev.map((v, j) => (j === i ? e.target.checked : v)))}
                    />
                    <div className="chatparse__item-main">
                      <strong>{t.title}</strong>
                      <span className="chatparse__item-meta">
                        负责人：{t.assigneeName || '未识别'} · 截止：{formatDue(t.dueDate)} · 优先级：{PRIORITY_LABELS[t.priority]}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {error ? <p className="field__error">{error}</p> : null}
        </div>

        <footer className="modal__footer">
          <button className="btn" type="button" onClick={onClose}>取消</button>
          <button className="btn btn--primary" type="button" onClick={handleImport} disabled={importing || !tasks.length}>
            {importing ? '导入中…' : `导入 ${tasks.filter((_, i) => checked[i]).length} 个任务`}
          </button>
        </footer>
      </div>
    </div>
  );
}
