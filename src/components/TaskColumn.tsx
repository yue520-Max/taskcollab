import type { Task, TaskStatus } from '../api/types';
import type { BoardColumnMeta } from './boardMeta';
import TaskCard from './TaskCard';
import './TaskColumn.css';

interface TaskColumnProps {
  column: BoardColumnMeta;
  tasks: Task[];
  onMove: (id: string, status: TaskStatus) => void;
  onDelete: (id: string) => void;
}

export default function TaskColumn({ column, tasks, onMove, onDelete }: TaskColumnProps) {
  return (
    <section className={`task-column task-column--${column.status}`}>
      <header className="task-column__header">
        <div>
          <h2 className="task-column__title">
            {column.title}
            <span className="task-column__count">{tasks.length}</span>
          </h2>
          <p className="task-column__hint">{column.hint}</p>
        </div>
      </header>
      <div className="task-column__body">
        {tasks.length === 0 ? (
          <p className="task-column__empty">暂无任务</p>
        ) : (
          tasks.map((task) => <TaskCard key={task.id} task={task} onMove={onMove} onDelete={onDelete} />)
        )}
      </div>
    </section>
  );
}
