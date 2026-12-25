import type { DragEvent } from 'react';
import { AlignLeft, Bell, Check, Clock, ListChecks, Repeat, RotateCcw, Trash2 } from 'lucide-react';
import type { Project, Task } from '../types';
import { useStore, useT } from '../store';
import { cn, PRIORITY_META } from '../lib/utils';
import { fmtTime, relativeDay, todayKey } from '../lib/date';
import { isOverdue } from '../lib/select';

interface Props {
  task: Task;
  project?: Project;
  showProject?: boolean;
  index?: number;
  onOpen: () => void;
  onDragStart?: (e: DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: DragEvent<HTMLDivElement>) => void;
  trashMode?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  onSelect?: (shift: boolean) => void;
}

export const TaskRow = ({
  task,
  project,
  showProject,
  index = 0,
  onOpen,
  onDragStart,
  onDrop,
  trashMode,
  selectMode,
  selected,
  onSelect,
}: Props) => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const toggleTask = useStore((s) => s.toggleTask);
  const deleteTask = useStore((s) => s.deleteTask);
  const restoreTask = useStore((s) => s.restoreTask);
  const destroyTask = useStore((s) => s.destroyTask);
  const toast = useStore((s) => s.toast);

  const done = task.subtasks.filter((s) => s.done).length;
  const total = task.subtasks.length;
  const overdue = isOverdue(task);
  const meta = PRIORITY_META[task.priority];

  const handleDelete = () => {
    deleteTask(task.id);
    toast(t('deletedToast'), {
      actionLabel: t('undo'),
      onAction: () => restoreTask(task.id),
      tone: 'danger',
    });
  };

  return (
    <div
      className={cn(
        'task-row',
        task.completed && 'is-done',
        overdue && 'is-overdue',
        trashMode && 'is-trash',
        selectMode && 'is-selectable',
        selected && 'is-selected',
      )}
      style={{ animationDelay: `${Math.min(index, 14) * 22}ms` }}
      onClick={(e) => (selectMode && onSelect ? onSelect(e.shiftKey) : onOpen())}
      draggable={!!onDragStart}
      onDragStart={onDragStart}
      onDragOver={(e) => onDrop && e.preventDefault()}
      onDrop={onDrop}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      {selectMode ? (
        <span className={cn('select-box', selected && 'is-on')} aria-hidden>
          {selected && <Check size={12} strokeWidth={3.2} />}
        </span>
      ) : (
        <button
          className="check"
          style={{ ['--check-color' as string]: meta.color }}
          onClick={(e) => {
            e.stopPropagation();
            if (!trashMode) toggleTask(task.id);
          }}
          aria-label={task.completed ? t('markIncomplete') : t('markComplete')}
          type="button"
        >
          <Check size={12} strokeWidth={3.2} />
        </button>
      )}

      <div className="task-body">
        <div className="task-line">
          <span className="task-title">{task.title}</span>
          {task.priority === 3 && <span className="flag" title={t('priorityHigh')}>!</span>}
        </div>
        <div className="task-meta">
          {task.due && (
            <span className={cn('chip date', overdue && 'danger', task.due === todayKey() && 'today')}>
              {relativeDay(task.due, lang)}
            </span>
          )}
          {task.time && (
            <span className="chip time">
              <Clock size={11} /> {fmtTime(task.time, lang)}
            </span>
          )}
          {task.recurrence !== 'none' && (
            <span className="chip subtle">
              <Repeat size={11} />
            </span>
          )}
          {task.reminder !== null && (
            <span className="chip subtle">
              <Bell size={11} />
            </span>
          )}
          {total > 0 && (
            <span className={cn('chip subtle', done === total && 'done')}>
              <ListChecks size={11} /> {done}/{total}
            </span>
          )}
          {task.notes && !total && (
            <span className="chip subtle">
              <AlignLeft size={11} />
            </span>
          )}
          {task.tags.map((tag) => (
            <span key={tag} className="chip tag">
              #{tag}
            </span>
          ))}
          {showProject && project && (
            <span className="chip project">
              <i style={{ background: project.color }} />
              {project.name}
            </span>
          )}
        </div>
      </div>

      <div className="task-actions">
        {trashMode ? (
          <>
            <button
              className="icon-btn sm"
              onClick={(e) => {
                e.stopPropagation();
                restoreTask(task.id);
                toast(t('undo'), { tone: 'success' });
              }}
              title={t('undo')}
              type="button"
            >
              <RotateCcw size={14} />
            </button>
            <button
              className="icon-btn sm danger"
              onClick={(e) => {
                e.stopPropagation();
                destroyTask(task.id);
              }}
              title={t('delete')}
              type="button"
            >
              <Trash2 size={14} />
            </button>
          </>
        ) : (
          <button
            className="icon-btn sm"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete();
            }}
            title={t('delete')}
            type="button"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
};
