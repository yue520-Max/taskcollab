import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSession, logout } from '../api/auth';
import { createTask, deleteTask, fetchTasks, updateTaskStatus } from '../api/tasks';
import type { NewTaskInput, Task, TaskStatus } from '../api/types';
import { BOARD_COLUMNS } from '../components/boardMeta';
import TaskColumn from '../components/TaskColumn';
import NewTaskModal from '../components/NewTaskModal';
import './BoardPage.css';

export default function BoardPage() {
  const navigate = useNavigate();
  const session = getSession();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setTasks(await fetchTasks());
    } catch (err) {
      setError(err instanceof Error ? err.message : '任务加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const grouped = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = { todo: [], doing: [], done: [] };
    tasks.forEach((task) => map[task.status].push(task));
    return map;
  }, [tasks]);

  async function handleCreate(input: NewTaskInput) {
    const created = await createTask(input);
    setTasks((prev) => [created, ...prev]);
  }

  async function handleMove(id: string, status: TaskStatus) {
    const snapshot = tasks;
    setTasks((prev) => prev.map((task) => (task.id === id ? { ...task, status } : task)));
    try {
      await updateTaskStatus(id, status);
    } catch (err) {
      setTasks(snapshot);
      setError(err instanceof Error ? err.message : '任务状态更新失败');
    }
  }

  async function handleDelete(id: string) {
    const snapshot = tasks;
    setTasks((prev) => prev.filter((task) => task.id !== id));
    try {
      await deleteTask(id);
    } catch (err) {
      setTasks(snapshot);
      setError(err instanceof Error ? err.message : '任务删除失败');
    }
  }

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  return (
    <div className="board">
      <header className="board__topbar">
        <div className="board__brand">
          <span className="board__logo">TB</span>
          <div>
            <h1 className="board__title">任务看板</h1>
            <p className="board__subtitle">共 {tasks.length} 个任务</p>
          </div>
        </div>
        <div className="board__actions">
          <span className="board__user">{session?.user?.email ?? '未登录'}</span>
          <button className="btn btn--primary" type="button" onClick={() => setModalOpen(true)}>
            + 新建任务
          </button>
          <button className="btn" type="button" onClick={handleLogout}>
            退出
          </button>
        </div>
      </header>

      {error ? (
        <div className="board__error" role="alert">
          <span>{error}</span>
          <button className="btn" type="button" onClick={() => void loadTasks()}>
            重试
          </button>
        </div>
      ) : null}

      <main className="board__columns">
        {loading
          ? BOARD_COLUMNS.map((column) => (
              <section className="board__skeleton" key={column.status} aria-label={`${column.title}加载中`}>
                <div className="board__skeleton-line board__skeleton-line--title" />
                <div className="board__skeleton-line" />
                <div className="board__skeleton-line" />
              </section>
            ))
          : BOARD_COLUMNS.map((column) => (
              <TaskColumn
                key={column.status}
                column={column}
                tasks={grouped[column.status]}
                onMove={handleMove}
                onDelete={handleDelete}
              />
            ))}
      </main>

      {modalOpen ? (
        <NewTaskModal
          defaultStatus="todo"
          onClose={() => setModalOpen(false)}
          onCreate={handleCreate}
        />
      ) : null}
    </div>
  );
}
