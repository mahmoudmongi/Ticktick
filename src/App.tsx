import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStore, useT } from './store';
import { addDays, fmtDate, todayKey } from './lib/date';
import { live } from './lib/select';
import { isTyping } from './lib/utils';
import { startSync, syncNow as runSync } from './lib/sync';
import { activeClientId, loadPublicConfig } from './lib/config';
import { authErrorKey } from './lib/errorText';
import { buildPushItems, syncPushSchedule } from './lib/push';
import { useReminders } from './hooks/useReminders';
import { filterSummary, liveFilters } from './lib/filters';
import { Sidebar } from './components/Sidebar';
import { TaskMenu } from './components/TaskMenu';
import { TopBar } from './components/TopBar';
import { MobileNav } from './components/MobileNav';
import { TaskListView } from './components/TaskListView';
import { CalendarView } from './components/CalendarView';
import { BoardView } from './components/BoardView';
import { MatrixView } from './components/MatrixView';
import { FocusView } from './components/FocusView';
import { HabitsView } from './components/HabitsView';
import { StatsView } from './components/StatsView';
import { TimelineView } from './components/TimelineView';
import { CountdownView } from './components/CountdownView';
import { NotesView } from './components/NotesView';
import { TagsView } from './components/TagsView';
import { SharedView } from './components/SharedView';
import { MiniView } from './components/MiniView';
import { Rail } from './components/Rail';
import { readShareToken } from './lib/share';
import { QuickAdd } from './components/QuickAdd';
import { TaskEditor } from './components/TaskEditor';
import { SearchPalette } from './components/SearchPalette';
import { SettingsDialog } from './components/SettingsDialog';
import { WelcomeDialog } from './components/WelcomeDialog';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { Toasts } from './components/Toasts';
import { cn } from './lib/utils';

export default function App() {
  const t = useT();
  const toast = useStore((s) => s.toast);
  const settings = useStore((s) => s.settings);
  const view = useStore((s) => s.view);
  const tasks = useStore((s) => s.tasks);
  const habits = useStore((s) => s.habits);
  const projects = useStore((s) => s.projects);
  const filters = useStore((s) => s.filters);
  const selectedId = useStore((s) => s.selectedTaskId);
  const sidebarOpen = (useStore((s) => s.settings.sidebar) ?? 'collapsed') === 'open';
  const updateSettings = useStore((s) => s.updateSettings);
  const toggleSidebar = useCallback(() => {
    updateSettings({ sidebar: sidebarOpen ? 'collapsed' : 'open' });
  }, [sidebarOpen, updateSettings]);
  const syncNow = useCallback(async () => {
    if (!activeClientId(useStore.getState())) {
      setSettingsFocus('sync');
      setSettingsOpen(true);
      return;
    }
    try {
      await runSync();
      toast(t('syncedNow'), { tone: 'success' });
    } catch (err) {
      const code = err instanceof Error ? err.message : 'unknown';
      toast(t(authErrorKey(code) ?? 'syncFailed'), { tone: 'danger' });
    }
  }, [t, toast]);
  const setView = useStore((s) => s.setView);
  const selectTask = useStore((s) => s.selectTask);
  const [navOpen, setNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFocus, setSettingsFocus] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [shareToken, setShareToken] = useState(() => readShareToken());
  const [mini, setMini] = useState(() => new URLSearchParams(window.location.search).get('view') === 'mini');

  useReminders();

  useEffect(() => {
    const today = todayKey();
    const open = tasks.filter((task) => !task.deletedAt && !task.completed && !task.wontDo && task.due && task.due <= today).length;
    const badge = navigator as Navigator & {
      setAppBadge?: (value?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (open > 0) void badge.setAppBadge?.(open);
    else void badge.clearAppBadge?.();
  }, [tasks]);

  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.accent = settings.accent ?? 'indigo';
    document.documentElement.dataset.scale = String(settings.scale ?? 1);
    document.documentElement.toggleAttribute('data-compact', !!settings.compact);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', settings.theme === 'dark' ? '#0B0C0F' : '#F6F5F1');
  }, [settings.lang, settings.theme, settings.accent, settings.scale, settings.compact]);

  useEffect(() => {
    void loadPublicConfig().then((config) => {
      if (config?.googleClientId) useStore.getState().setBuiltinClientId(config.googleClientId);
    });
    startSync();
    const params = new URLSearchParams(window.location.search);
    const lang = params.get('lang');
    const theme = params.get('theme');
    const patch: Record<string, string> = {};
    if (lang === 'ar' || lang === 'en') patch.lang = lang;
    if (theme === 'light' || theme === 'dark') patch.theme = theme;
    if (Object.keys(patch).length) useStore.getState().updateSettings(patch);
    const taskParam = params.get('task');
    if (taskParam) selectTask(taskParam);
    const v = params.get('view');
    const smart = ['inbox', 'today', 'next7', 'all', 'completed', 'wontdo', 'trash', 'calendar', 'board', 'matrix', 'focus', 'habits', 'timeline', 'stats', 'countdown', 'notes', 'tags'];
    if (v && smart.includes(v)) setView({ type: 'smart', id: v as never });
    if (v === 'project' && params.get('project')) setView({ type: 'project', id: params.get('project')! });
    if (v === 'tag' && params.get('tag')) setView({ type: 'tag', id: params.get('tag')! });
    if (params.has('habit')) setView({ type: 'smart', id: 'habits' as never });
    const doneParam = params.get('complete');
    if (doneParam) {
      const state = useStore.getState();
      if (state.tasks.some((task) => task.id === doneParam && !task.completed)) {
        state.toggleTask(doneParam);
        state.toast(state.settings.lang === 'ar' ? 'اتعلمت كـ تم من الإشعار' : 'Completed from the notification', {
          tone: 'success',
        });
      }
    }
    const shared = params.get('text') || params.get('title') || '';
    if (shared.trim() || params.has('quick')) {
      const prefill = [params.get('title'), params.get('text'), params.get('url')]
        .filter((part): part is string => Boolean(part && part.trim()))
        .join(' ')
        .trim();
      window.setTimeout(
        () => window.dispatchEvent(new CustomEvent('maham:quickadd', { detail: prefill || undefined })),
        150,
      );
    }
    if (params.has('settings')) {
      setSettingsFocus(params.get('settings') || null);
      setSettingsOpen(true);
    }
  }, [setView, selectTask]);

  useEffect(() => {
    const open = (event: Event) => {
      setSettingsFocus((event as CustomEvent<string | undefined>).detail ?? null);
      setSettingsOpen(true);
    };
    window.addEventListener('maham:settings', open);
    return () => window.removeEventListener('maham:settings', open);
  }, []);

  // Keep the Worker's reminder list in step with the local tasks when push is on.
  useEffect(() => {
    if (!settings.pushEnabled) return;
    const timer = window.setTimeout(() => {
      const state = useStore.getState();
      void syncPushSchedule(
        state.deviceId,
        buildPushItems(state.tasks, state.projects, {
          lang: state.settings.lang,
          habits: state.habits,
          digestTime: state.settings.digestTime ?? null,
          quiet:
            state.settings.quietFrom && state.settings.quietTo
              ? { from: state.settings.quietFrom, to: state.settings.quietTo }
              : null,
        }),
      );
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [
    tasks,
    projects,
    habits,
    settings.pushEnabled,
    settings.lang,
    settings.digestTime,
    settings.quietFrom,
    settings.quietTo,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (shortcutsOpen) setShortcutsOpen(false);
        else if (navOpen) setNavOpen(false);
        else if (useStore.getState().selectedTaskId) selectTask(null);
        return;
      }
      if (isTyping(e.target) || mod || e.altKey) return;
      if (searchOpen || settingsOpen) return;
      switch (e.key.toLowerCase()) {
        case 'q':
          e.preventDefault();
          window.dispatchEvent(new Event('maham:quickadd'));
          break;
        case 't':
          setView({ type: 'smart', id: 'today' });
          break;
        case 'i':
          setView({ type: 'smart', id: 'inbox' });
          break;
        case 'c':
          setView({ type: 'smart', id: 'calendar' });
          break;
        case 'b':
          setView({ type: 'smart', id: 'board' });
          break;
        case 'f':
          setView({ type: 'smart', id: 'focus' });
          break;
        case 'h':
          setView({ type: 'smart', id: 'habits' });
          break;
        case '/':
          e.preventDefault();
          setSearchOpen(true);
          break;
        case '?':
          setShortcutsOpen(true);
          break;
        case 'p':
          e.preventDefault();
          window.print();
          break;
        case 'm':
          setView({ type: 'smart', id: 'matrix' });
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, settingsOpen, shortcutsOpen, navOpen, selectTask, setView, toggleSidebar]);

  const meta = useMemo(() => {
    const alive = live(tasks);
    const open = alive.filter((x) => !x.completed);
    const today = todayKey();
    if (view.type === 'project') {
      const project = projects.find((p) => p.id === view.id);
      const mine = alive.filter((x) => x.projectId === view.id);
      return {
        title: project?.name ?? t('projects'),
        sub: t('projectSub', { n: mine.filter((x) => !x.completed).length, done: mine.filter((x) => x.completed).length }),
      };
    }
    if (view.type === 'tag') {
      return { title: `#${view.id}`, sub: t('tagSub', { tag: view.id }) };
    }
    if (view.type === 'filter') {
      const filter = liveFilters(filters).find((f) => f.id === view.id);
      if (!filter) return { title: t('filters') };
      return {
        title: filter.name,
        sub: filterSummary(filter.cond, settings.lang, projects),
      };
    }
    switch (view.id) {
      case 'inbox':
        return { title: t('inbox'), sub: t('inboxSub', { n: open.filter((x) => !x.due).length }) };
      case 'today':
        return {
          title: t('today'),
          sub: `${fmtDate(today, settings.lang)} · ${t('todaySub', { n: open.filter((x) => !!x.due && x.due <= today).length })}`,
        };
      case 'next7':
        return {
          title: t('next7'),
          sub: `${fmtDate(today, settings.lang, false)} — ${fmtDate(addDays(today, 6), settings.lang, false)}`,
        };
      case 'all':
        return { title: t('all'), sub: t('nTasks', { n: open.length }) };
      case 'completed':
        return { title: t('completed'), sub: t('completedSub', { n: alive.filter((x) => x.completed).length }) };
      case 'wontdo':
        return { title: t('wontDoGroup'), sub: t('nTasks', { n: alive.filter((x) => x.wontDo).length }) };
      case 'trash':
        return { title: t('trash'), sub: t('nTasks', { n: tasks.filter((x) => x.deletedAt).length }) };
      case 'calendar':
        return { title: t('calendar') };
      case 'board':
        return { title: t('board'), sub: t('boardSub') };
      case 'matrix':
        return { title: t('matrix'), sub: t('matrixSub') };
      case 'focus':
        return { title: t('focusTitle'), sub: t('focusSub') };
      case 'habits':
        return { title: t('habitsTitle'), sub: t('habitsSub') };
      case 'stats':
        return { title: t('statsTitle'), sub: t('statsSub') };
      case 'countdown':
        return { title: t('cdTitle'), sub: t('cdSub') };
      case 'notes':
        return { title: t('notesTitle'), sub: t('notesSub') };
      case 'tags':
        return { title: t('tagsTitle'), sub: t('tagsSub') };
      default:
        return { title: t('brand') };
    }
  }, [view, tasks, projects, filters, settings.lang, t]);

  const isList =
    view.type === 'project' ||
    view.type === 'tag' ||
    view.type === 'filter' ||
    (view.type === 'smart' && ['inbox', 'today', 'next7', 'all', 'completed', 'wontdo', 'trash'].includes(view.id));
  const showQuickAdd = view.type !== 'smart' || !['calendar', 'board', 'matrix', 'focus', 'habits', 'stats', 'timeline', 'countdown', 'notes', 'trash', 'completed', 'wontdo'].includes(view.id);

  if (mini) {
    return (
      <MiniView
        onOpen={() => {
          window.history.replaceState(null, '', `${window.location.pathname}?view=today`);
          setMini(false);
          setView({ type: 'smart', id: 'today' });
        }}
      />
    );
  }

  if (shareToken) {
    return (
      <SharedView
        token={shareToken}
        onClose={() => {
          window.history.replaceState(null, '', window.location.pathname);
          setShareToken('');
        }}
      />
    );
  }

  return (
    <div
      className={cn(
        'app',
        selectedId && 'has-detail',
        !sidebarOpen && 'rail-only',
        navOpen && 'nav-open',
        (settings.scale ?? 1) !== 1 && 'zoomed',
      )}
    >
      <Rail
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        onSearch={() => setSearchOpen(true)}
        onSyncNow={syncNow}
        onOpenNotifications={() => {
          setSettingsFocus('notifications');
          setSettingsOpen(true);
        }}
        onOpenSettings={() => {
          setSettingsFocus(null);
          setSettingsOpen(true);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <Sidebar
        open={navOpen}
        onClose={() => setNavOpen(false)}
        onToggleSidebar={toggleSidebar}
        onOpenSettings={() => {
          setSettingsFocus(null);
          setSettingsOpen(true);
        }}
        onOpenSync={() => {
          setSettingsFocus('sync');
          setSettingsOpen(true);
        }}
      />

      <TaskMenu />
      <div className="workspace">
        <TopBar
          title={meta.title}
          subtitle={meta.sub}
          onMenu={() => setNavOpen(true)}
          onSearch={() => setSearchOpen(true)}
          onSettings={() => setSettingsOpen(true)}
        />
        <main className={cn('view', `view-${view.type === 'smart' ? view.id : view.type}`)}>
          {view.type === 'smart' && view.id === 'calendar' && <CalendarView />}
          {view.type === 'smart' && view.id === 'board' && <BoardView />}
          {view.type === 'smart' && view.id === 'matrix' && <MatrixView />}
          {view.type === 'smart' && view.id === 'focus' && <FocusView />}
          {view.type === 'smart' && view.id === 'habits' && <HabitsView />}
          {view.type === 'smart' && view.id === 'stats' && <StatsView />}
          {view.type === 'smart' && view.id === 'timeline' && <TimelineView />}
          {view.type === 'smart' && view.id === 'countdown' && <CountdownView />}
          {view.type === 'smart' && view.id === 'notes' && <NotesView />}
          {view.type === 'smart' && view.id === 'tags' && <TagsView />}
          {isList && <TaskListView view={view} query="" />}
        </main>
        {showQuickAdd && <QuickAdd />}
      </div>

      {selectedId && <TaskEditor />}
      <WelcomeDialog />
      <MobileNav onMenu={() => setNavOpen(true)} />
      {navOpen && <div className="scrim nav-scrim" onClick={() => setNavOpen(false)} />}
      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <SettingsDialog
        open={settingsOpen}
        focus={settingsFocus}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsFocus(null);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Toasts />
    </div>
  );
}
