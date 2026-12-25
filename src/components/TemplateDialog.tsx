import { useMemo } from 'react';
import { FilePlus2, Trash2 } from 'lucide-react';
import { INBOX, useStore, useT } from '../store';
import { live } from '../lib/select';
import { uid } from '../lib/utils';
import { Modal } from './ui';

export const TemplateDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const t = useT();
  const templates = useStore((s) => s.templates);
  const projects = useStore((s) => s.projects);
  const addTask = useStore((s) => s.addTask);
  const deleteTemplate = useStore((s) => s.deleteTemplate);
  const selectTask = useStore((s) => s.selectTask);
  const toast = useStore((s) => s.toast);

  const alive = useMemo(() => live(templates), [templates]);
  const projectName = (id: string) => live(projects).find((p) => p.id === id)?.name ?? t('inbox');

  const use = (id: string) => {
    const tpl = alive.find((x) => x.id === id);
    if (!tpl) return;
    const taskId = addTask({
      title: tpl.title,
      notes: tpl.notes,
      priority: tpl.priority,
      tags: tpl.tags,
      projectId: tpl.projectId || INBOX,
      recurrence: tpl.recurrence,
      estimate: tpl.estimate,
      subtasks: tpl.subtasks.map((title) => ({ id: uid(), title, done: false })),
      links: tpl.links.map((l) => ({ id: uid(), ...l })),
    });
    selectTask(taskId);
    onClose();
    toast(t('templateUsed'), { tone: 'success' });
  };

  return (
    <Modal open={open} onClose={onClose} width={520} className="template-modal">
      <header className="modal-head">
        <h2>{t('templates')}</h2>
        <button className="icon-btn sm" onClick={onClose} type="button" aria-label={t('close')}>
          ×
        </button>
      </header>

      {!alive.length && <p className="set-note">{t('noTemplates')}</p>}

      <ul className="template-list">
        {alive.map((tpl) => (
          <li key={tpl.id}>
            <button className="template-pick" type="button" onClick={() => use(tpl.id)}>
              <FilePlus2 size={15} />
              <span className="template-name">{tpl.name}</span>
              <span className="template-meta">
                {projectName(tpl.projectId)}
                {tpl.subtasks.length > 0 && ` · ${tpl.subtasks.length} ${t('subtasksWord')}`}
              </span>
            </button>
            <button
              className="icon-btn sm danger"
              type="button"
              aria-label={t('delete')}
              onClick={() => deleteTemplate(tpl.id)}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
};
