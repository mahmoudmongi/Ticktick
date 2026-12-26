import { useMemo, useRef, useState } from 'react';
import { Eye, FolderPlus, Pencil, Pin, PinOff, Plus, Search, Trash2, X } from 'lucide-react';
import { useStore, useT } from '../store';
import { mdToHtml, noteSnippet } from '../lib/markdown';
import { fmtDate, toKey } from '../lib/date';
import { cn } from '../lib/utils';

const COLORS = ['#2D50E6', '#12A594', '#E9A23B', '#8E4EC6', '#E5484D', '#64748B'];

export const NotesView = () => {
  const t = useT();
  const lang = useStore((s) => s.settings.lang);
  const notes = useStore((s) => s.notes);
  const folders = useStore((s) => s.noteFolders);
  const addNote = useStore((s) => s.addNote);
  const updateNote = useStore((s) => s.updateNote);
  const deleteNote = useStore((s) => s.deleteNote);
  const addNoteFolder = useStore((s) => s.addNoteFolder);

  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');
  const [addingFolder, setAddingFolder] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const liveFolders = useMemo(() => folders.filter((f) => !f.deletedAt), [folders]);
  const liveNotes = useMemo(() => notes.filter((n) => !n.deletedAt), [notes]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return liveNotes
      .filter((n) => (folder === 'all' ? true : n.folderId === folder))
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }, [liveNotes, folder, query]);

  const editing = editingId ? liveNotes.find((n) => n.id === editingId) ?? null : null;

  const create = () => {
    const id = addNote({
      title: t('noteUntitled'),
      folderId: folder === 'all' ? liveFolders[0]?.id : folder,
    });
    setEditingId(id);
    setPreview(false);
    requestAnimationFrame(() => bodyRef.current?.focus());
  };

  const submitFolder = () => {
    const name = folderDraft.trim();
    if (name) addNoteFolder(name, COLORS[liveFolders.length % COLORS.length]);
    setFolderDraft('');
    setAddingFolder(false);
  };

  return (
    <div className="notes-view">
      <div className="notes-bar">
        <div className="notes-search">
          <Search size={14} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('notesSearch')}
            aria-label={t('notesSearch')}
          />
          {query && (
            <button className="icon-btn sm" onClick={() => setQuery('')} aria-label={t('clear')} type="button">
              <X size={12} />
            </button>
          )}
        </div>
        <button className="btn btn-primary sm" onClick={create} type="button">
          <Plus size={14} /> {t('noteNew')}
        </button>
      </div>

      <div className="note-folders">
        <button
          className={cn('note-folder', folder === 'all' && 'on')}
          onClick={() => setFolder('all')}
          type="button"
        >
          {t('noteAll')}
          <i>{liveNotes.length}</i>
        </button>
        {liveFolders.map((f) => (
          <button
            key={f.id}
            className={cn('note-folder', folder === f.id && 'on')}
            onClick={() => setFolder(f.id)}
            type="button"
          >
            <span className="note-dot" style={{ background: f.color }} />
            {f.name}
            <i>{liveNotes.filter((n) => n.folderId === f.id).length}</i>
          </button>
        ))}
        {addingFolder ? (
          <input
            className="note-folder-input"
            autoFocus
            value={folderDraft}
            placeholder={t('noteFolderName')}
            onChange={(e) => setFolderDraft(e.target.value)}
            onBlur={submitFolder}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitFolder();
              if (e.key === 'Escape') setAddingFolder(false);
            }}
          />
        ) : (
          <button className="note-folder add" onClick={() => setAddingFolder(true)} type="button">
            <FolderPlus size={12} /> {t('noteFolderNew')}
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <p className="set-note">{query ? t('notesNoMatch') : t('notesEmpty')}</p>
      ) : (
        <div className="note-grid">
          {list.map((note) => (
            <article
              key={note.id}
              className={cn('note-card', note.pinned && 'is-pinned')}
              style={{ ['--nc' as string]: note.color }}
              onClick={() => {
                setEditingId(note.id);
                setPreview(true);
              }}
            >
              <header>
                <h3>{note.title || t('noteUntitled')}</h3>
                <button
                  className="icon-btn sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateNote(note.id, { pinned: !note.pinned });
                  }}
                  aria-label={note.pinned ? t('noteUnpin') : t('notePin')}
                  type="button"
                >
                  {note.pinned ? <Pin size={12} /> : <PinOff size={12} />}
                </button>
              </header>
              <p>{noteSnippet(note.body) || t('noteEmptyBody')}</p>
              <footer>
                <span>{fmtDate(toKey(new Date(note.updatedAt)), lang, false)}</span>
                <span className="note-folder-tag">
                  {liveFolders.find((f) => f.id === note.folderId)?.name ?? t('noteAll')}
                </span>
              </footer>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <div className="note-drawer" role="dialog" aria-modal="true">
          <div className="note-drawer-head">
            <input
              className="note-title-input"
              value={editing.title}
              placeholder={t('noteUntitled')}
              onChange={(e) => updateNote(editing.id, { title: e.target.value })}
            />
            <div className="note-drawer-actions">
              <button
                className={cn('btn btn-ghost sm', preview && 'is-on')}
                onClick={() => setPreview((v) => !v)}
                type="button"
              >
                <Eye size={13} /> {t('notePreview')}
              </button>
              <button
                className={cn('icon-btn sm', editing.pinned && 'is-on')}
                onClick={() => updateNote(editing.id, { pinned: !editing.pinned })}
                aria-label={t('notePin')}
                type="button"
              >
                <Pin size={13} />
              </button>
              <button
                className="icon-btn sm"
                onClick={() => {
                  deleteNote(editing.id);
                  setEditingId(null);
                }}
                aria-label={t('delete')}
                type="button"
              >
                <Trash2 size={13} />
              </button>
              <button className="icon-btn sm" onClick={() => setEditingId(null)} aria-label={t('close')} type="button">
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="note-drawer-meta">
            <select
              className="input"
              value={editing.folderId}
              onChange={(e) => updateNote(editing.id, { folderId: e.target.value })}
              aria-label={t('noteFolder')}
            >
              {liveFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <div className="cd-colors">
              {COLORS.map((c) => (
                <button
                  key={c}
                  className={cn('cd-color', c === editing.color && 'on')}
                  style={{ background: c }}
                  onClick={() => updateNote(editing.id, { color: c })}
                  aria-label={c}
                  type="button"
                />
              ))}
            </div>
            <span className="note-stamp">
              <Pencil size={11} /> {fmtDate(toKey(new Date(editing.updatedAt)), lang, false)}
            </span>
          </div>

          {preview ? (
            <div
              className="note-preview"
              dangerouslySetInnerHTML={{ __html: mdToHtml(editing.body) }}
            />
          ) : (
            <textarea
              ref={bodyRef}
              className="note-body"
              value={editing.body}
              placeholder={t('noteBodyPlaceholder')}
              onChange={(e) => updateNote(editing.id, { body: e.target.value })}
            />
          )}
        </div>
      )}
    </div>
  );
};
