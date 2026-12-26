import { useState, type DragEvent } from 'react';
import {
  AlignLeft,
  Ban,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Link2,
  ListChecks,
  MessageSquare,
  Paperclip,
  Repeat,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { Project, Task } from '../types';
import { useStore, useT } from '../store';
import { cn, PRIORITY_META } from '../lib/utils';
import { fmtTime, relativeDay, shortDate, todayKey } from '../lib/date';
import { isOverdue } from '../lib/select';
import { taskMenuHandlers } from './TaskMenu';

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
  expanded?: boolean;
  onToggleExpand?: () => void;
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
  expanded,
  onToggleExpand,
}: Props) => {
  const menuProps = taskMenuHandlers(task.id);
  const langDir = useStore((s) => s.settings.lang);
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const toggleTask = useStore((s) => s.toggleTask);
  const toggleWontDo = useStore((s) => s.toggleWontDo);
  const toggleSubtask = useStore((s) => s.toggleSubtask);
  const deleteTask = useStore((s) => s.deleteTask);
  const restoreTask = useStore((s) => s.restoreTask);
  const destroyTask = useStore((s) => s.destroyTask);
  const toast = useStore((s) => s.toast);
  const [flash, setFlash] = useState(false);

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
        (task.completed || flash) && 'is-done',
        task.wontDo && 'is-wont',
        overdue && 'is-overdue',
        trashMode && 'is-trash',
        selectMode && 'is-selectable',
        selected && 'is-selected',
      )}
      style={{ animationDelay: `${Math.min(index, 14) * 22}ms` }}
      onClick={(e) => (selectMode && onSelect ? onSelect(e.shiftKey) : onOpen())}
      {...menuProps}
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
            if (trashMode || flash) return;
            if (task.completed) {
              toggleTask(task.id);
              return;
            }
            // The row is removed as soon as the store flips, so the tick is shown first.
            setFlash(true);
            window.setTimeout(() => toggleTask(task.id), 420);
          }}
          aria-label={task.completed ? t('markIncomplete') : t('markComplete')}
          type="button"
        >
          <Check size={12} strokeWidth={3.2} />
        </button>
      )}

      <div className="task-body">
        <div className="task-line">
          {total > 0 && onToggleExpand && (
            <button
              className="caret"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand();
              }}
              aria-label={t(expanded ? 'collapse' : 'expand')}
              type="button"
            >
              {expanded ? <ChevronDown size={13} /> : langDir === 'ar' ? <ChevronLeft size={13} /> : <ChevronRight size={13} />}
            </button>
          )}
          <span className="task-title">{task.title}</span>
          {task.priority === 3 && <span className="flag" title={t('priorityHigh')}>!</span>}
        </div>
        <div className="task-meta">
          {task.due && (
            <span className={cn('chip date', overdue && 'danger', task.due === todayKey() && 'today')}>
              {task.start && task.start !== task.due && (
                <span className="chip-range">{shortDate(task.start, lang)} ← </span>
              )}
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
          {(task.links?.length ?? 0) > 0 && (
            <span className="chip subtle">
              <Link2 size={11} /> {task.links!.length}
            </span>
          )}
          {(task.comments?.length ?? 0) > 0 && (
            <span className="chip subtle">
              <MessageSquare size={11} /> {task.comments!.length}
            </span>
          )}
          {(task.attachments?.length ?? 0) > 0 && (
            <span className="chip subtle">
              <Paperclip size={11} /> {task.attachments!.length}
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
        {expanded && total > 0 && (
          <ul className="subtasks-inline">
            {task.subtasks.map((sub) => (
              <li key={sub.id} className={cn(sub.done && 'is-done')}>
                <button
                  className="check sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSubtask(task.id, sub.id);
                  }}
                  aria-label={sub.done ? t('markIncomplete') : t('markComplete')}
                  type="button"
                >
                  <Check size={9} strokeWidth={3.4} />
                </button>
                <span>{sub.title}</span>
              </li>
            ))}
          </ul>
        )}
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
          <>
            <button
              className={cn('icon-btn sm', task.wontDo && 'is-active')}
              onClick={(e) => {
                e.stopPropagation();
                toggleWontDo(task.id);
              }}
              title={t(task.wontDo ? 'clearWontDo' : 'markWontDo')}
              aria-label={t(task.wontDo ? 'clearWontDo' : 'markWontDo')}
              type="button"
            >
              <Ban size={14} />
            </button>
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
          </>
        )}
      </div>
    </div>
  );
};
