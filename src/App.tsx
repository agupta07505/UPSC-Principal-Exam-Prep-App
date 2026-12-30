import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  ExamAttempt,
  ExamMode,
  Folder,
  InProgressSession,
  MistakeRecord,
  NavSection,
  Notebook,
  SavedQuestionRecord,
} from './types/schema';
import { ImportPaperPayloadSchema } from './types/schema';
import {
  db,
  DEFAULT_SETTINGS,
  exportFullBackup,
  importFullBackup,
  initializeDatabase,
  loadAttemptWithSnapshots,
  loadInProgressWithRefs,
  loadNotebookWithQuestions,
  recordMistakesFromAnswers,
  recordSingleMistakeOrCorrect,
} from './db/database';
import {
  checkAuthSession,
  configureSyncCallbacks,
  loginWithCredentials,
  logoutSession,
  mongoSync,
  pushAllLocalToMongo,
  syncStartupWithMongo,
  type MongoHealth,
} from './db/mongoSync';
import { getDaysUntilExam } from './data/syllabus';
import {
  computeAttemptResult,
  shuffleArray,
  type QuestionRef,
} from './services/scoring';
import { extractAndValidatePaperJson } from './services/jsonExtract';
import type { CommandTemplate } from './data/commands';

import { Sidebar } from './components/Sidebar';
import { LoginPage } from './components/LoginPage';
import { HomeDocuments } from './components/HomeDocuments';
import { ExamSetupModal } from './components/ExamSetupModal';
import { SavedView } from './components/SavedView';
import { MistakesView } from './components/MistakesView';
import {
  NewFolderModal,
  NewNotebookModal,
  RenameModal,
} from './components/NewItemModals';

// Code-split heavy views (Recharts, pdfjs-dist, @google/genai) so initial load stays tiny & instant!
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const ExamRunner = lazy(() =>
  import('./components/ExamRunner').then((m) => ({ default: m.ExamRunner }))
);
const ResultView = lazy(() =>
  import('./components/ResultView').then((m) => ({ default: m.ResultView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const CommandsView = lazy(() =>
  import('./components/CommandsView').then((m) => ({ default: m.CommandsView }))
);
const GenerateModal = lazy(() =>
  import('./components/GenerateModal').then((m) => ({ default: m.GenerateModal }))
);

function downloadJsonFile(fileName: string, content: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [nav, setNav] = useState<NavSection>('documents');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [mongoHealth, setMongoHealth] = useState<MongoHealth>({
    reachable: false,
    connected: false,
  });
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [savedRecords, setSavedRecords] = useState<SavedQuestionRecord[]>([]);
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [inProgressList, setInProgressList] = useState<InProgressSession[]>([]);

  // Active exam / result views
  const [activeSession, setActiveSession] = useState<InProgressSession | null>(null);
  const [activeResult, setActiveResult] = useState<ExamAttempt | null>(null);

  // Modals
  const [setupState, setSetupState] = useState<{
    notebook: Notebook;
    preferredMode: ExamMode;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newNotebookOpen, setNewNotebookOpen] = useState(false);
  const [generateState, setGenerateState] = useState<{
    open: boolean;
    count?: number;
    title?: string;
    extraPrompt?: string;
  }>({ open: false });
  const [renameTarget, setRenameTarget] = useState<
    | { type: 'folder'; item: Folder }
    | { type: 'notebook'; item: Notebook }
    | null
  >(null);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3000);
  }, []);

  const refreshAll = useCallback(async () => {
    const [s, f, n, sv, mk, att, prog] = await Promise.all([
      db.settings.get('default'),
      db.folders.toArray(),
      db.notebooks.toArray(),
      db.savedQuestions.toArray(),
      db.mistakes.toArray(),
      db.attempts.toArray(),
      db.inProgress.toArray(),
    ]);
    setSettings(s ?? DEFAULT_SETTINGS);
    setFolders(f);
    setNotebooks(n);
    setSavedRecords(sv);
    setMistakes(mk);
    setAttempts(att);
    setInProgressList(prog);
  }, []);

  useEffect(() => {
    configureSyncCallbacks({
      onUnauthorized: () => setAuthenticated(false),
      onSynced: () => {
        void refreshAll();
      },
    });
    void (async () => {
      // Check auth immediately — render Login page right away if signed out!
      const auth = await checkAuthSession();
      setAuthenticated(auth.authenticated);
      setAuthChecked(true);

      // Load ONLY tiny local metadata shells (~5 KB) — never blocks on 1,000 MCQs or Atlas!
      await initializeDatabase();
      await refreshAll();
      setReady(true);

      // Sync lightweight metadata (/api/sync/meta ~2 KB) in background
      if (auth.authenticated) {
        void syncStartupWithMongo().then((health) => {
          setMongoHealth(health);
        });
      }
    })();
  }, [refreshAll]);

  const handleLogin = async (userId: string, password: string) => {
    const res = await loginWithCredentials(userId, password);
    if (!res.ok) return res;
    setAuthenticated(true);
    // Show UI immediately from tiny local metadata, sync remote in background
    void initializeDatabase()
      .then(() => refreshAll())
      .then(() => syncStartupWithMongo())
      .then((health) => {
        setMongoHealth(health);
        void refreshAll();
      });
    showToast('Signed in.');
    return { ok: true };
  };

  const handleLogout = async () => {
    await logoutSession();
    setAuthenticated(false);
    setActiveSession(null);
    setActiveResult(null);
    setSettingsOpen(false);
  };

  const savedMap = useMemo(() => {
    const map: Record<string, SavedQuestionRecord> = {};
    for (const r of savedRecords) map[r.key] = r;
    return map;
  }, [savedRecords]);

  const unmasteredMistakeCount = useMemo(
    () => mistakes.filter((m) => !m.mastered).length,
    [mistakes]
  );

  const inProgressByNotebook = useMemo(() => {
    const map: Record<string, InProgressSession> = {};
    const sorted = [...inProgressList].sort((a, b) => a.updatedAt - b.updatedAt);
    for (const s of sorted) {
      map[s.notebookId] = s;
    }
    return map;
  }, [inProgressList]);

  const daysLeft = getDaysUntilExam(settings.examDate);

  // Settings save
  const handleSaveSettings = async (updated: AppSettings) => {
    const withTs: AppSettings = { ...updated, updatedAt: Date.now() };
    await db.settings.put(withTs);
    mongoSync.putSettings(withTs);
    setSettings(withTs);
    showToast('Settings saved.');
  };

  // Folder CRUD
  const handleCreateFolder = async (folder: Folder) => {
    await db.folders.put(folder);
    mongoSync.putFolder(folder);
    await refreshAll();
    showToast(`Folder "${folder.name}" created.`);
  };

  const handleToggleStarFolder = async (folder: Folder) => {
    const updated = { ...folder, starred: !folder.starred };
    await db.folders.put(updated);
    mongoSync.putFolder(updated);
    await refreshAll();
  };

  const handleDeleteFolder = async (folder: Folder) => {
    if (
      !window.confirm(
        `Delete folder "${folder.name}"? Any notebooks inside will be moved back to Documents.`
      )
    ) {
      return;
    }
    const inside = notebooks.filter((n) => n.folderId === folder.id);
    for (const nb of inside) {
      const full = nb.questions.length > 0 ? nb : await loadNotebookWithQuestions(nb.id);
      const moved = { ...(full ?? nb), folderId: null, updatedAt: Date.now() };
      await db.notebooks.put(moved);
      mongoSync.putNotebook(moved);
    }
    await db.folders.delete(folder.id);
    mongoSync.deleteFolder(folder.id);
    if (currentFolderId === folder.id) setCurrentFolderId(null);
    await refreshAll();
    showToast(`Deleted folder "${folder.name}".`);
  };

  // Notebook CRUD
  const handleCreateNotebook = async (notebook: Notebook) => {
    await db.notebooks.put(notebook);
    mongoSync.putNotebook(notebook);
    await refreshAll();
    showToast(`Notebook "${notebook.title}" saved (${notebook.questions.length} Qs).`);
  };

  const handleToggleStarNotebook = async (nb: Notebook) => {
    const full = nb.questions.length > 0 ? nb : await loadNotebookWithQuestions(nb.id);
    const updated = { ...(full ?? nb), starred: !nb.starred, updatedAt: Date.now() };
    await db.notebooks.put(updated);
    mongoSync.putNotebook(updated);
    await refreshAll();
  };

  const handleMoveNotebook = async (nb: Notebook, folderId: string | null) => {
    const full = nb.questions.length > 0 ? nb : await loadNotebookWithQuestions(nb.id);
    const updated = { ...(full ?? nb), folderId, updatedAt: Date.now() };
    await db.notebooks.put(updated);
    mongoSync.putNotebook(updated);
    await refreshAll();
    showToast(`Moved "${nb.title}".`);
  };

  const handleExportNotebook = async (nb: Notebook) => {
    const full = nb.questions.length > 0 ? nb : await loadNotebookWithQuestions(nb.id);
    const target = full ?? nb;
    const slug = target.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadJsonFile(
      `${slug || 'paper'}.json`,
      JSON.stringify(
        {
          title: target.title,
          subtitle: target.subtitle,
          sourceMaterialName: target.sourceMaterialName,
          coverStyle: target.coverStyle,
          examConfig: target.examConfig,
          questions: target.questions,
        },
        null,
        2
      )
    );
    showToast(`Exported ${slug || 'paper'}.json`);
  };

  const handleDeleteNotebook = async (nb: Notebook) => {
    if (!window.confirm(`Delete notebook "${nb.title}" and its questions?`)) {
      return;
    }
    await db.notebooks.delete(nb.id);
    await db.savedQuestions.where('notebookId').equals(nb.id).delete();
    await db.mistakes.where('notebookId').equals(nb.id).delete();
    const prog = await db.inProgress.where('notebookId').equals(nb.id).toArray();
    for (const s of prog) {
      await db.inProgress.delete(s.id);
      mongoSync.deleteInProgress(s.id);
    }
    mongoSync.deleteNotebook(nb.id);
    await refreshAll();
    showToast(`Deleted "${nb.title}".`);
  };

  // Import paper JSON (file or pasted string)
  const importRawPaperJson = async (
    raw: string,
    targetFolderId: string | null = currentFolderId
  ) => {
    const obj = extractAndValidatePaperJson(raw);
    const parsed = ImportPaperPayloadSchema.safeParse(obj);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new Error(
        `Invalid question paper JSON at "${issue?.path.join('.') || 'root'}": ${issue?.message ?? 'Check schema'}`
      );
    }

    const now = Date.now();
    const nb: Notebook = {
      id: `nb-${now.toString(36)}`,
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      folderId: targetFolderId,
      coverStyle: parsed.data.coverStyle ?? 'minimal-blue',
      starred: false,
      isSample: false,
      sourceMaterialName: parsed.data.sourceMaterialName,
      examConfig: {
        durationMinutes:
          parsed.data.examConfig?.durationMinutes ??
          Math.max(10, parsed.data.questions.length),
        marksPerQuestion: parsed.data.examConfig?.marksPerQuestion ?? 3,
        negativeFraction: parsed.data.examConfig?.negativeFraction ?? 1 / 3,
        bilingual: false,
      },
      questions: parsed.data.questions.map((q, idx) => ({
        ...q,
        number: q.number ?? idx + 1,
      })),
      createdAt: now,
      updatedAt: now,
    };

    await db.notebooks.put(nb);
    mongoSync.putNotebook(nb);
    await refreshAll();
    setNav('documents');
    showToast(`Imported "${nb.title}" with ${nb.questions.length} verified MCQs!`);
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const raw = await file.text();
      await importRawPaperJson(raw, currentFolderId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import JSON.');
    }
  };

  // Save / Note management
  const handleToggleSave = async (notebookId: string, questionId: string) => {
    const key = `${notebookId}::${questionId}`;
    const existing = await db.savedQuestions.get(key);
    if (existing) {
      await db.savedQuestions.delete(key);
      mongoSync.deleteSaved(key);
      showToast('Removed from Saved.');
    } else {
      const rec: SavedQuestionRecord = {
        key,
        notebookId,
        questionId,
        savedAt: Date.now(),
        note: '',
      };
      await db.savedQuestions.put(rec);
      mongoSync.putSaved(rec);
      showToast('Saved for revision.');
    }
    await refreshAll();
  };

  const handleUpdateNote = async (
    notebookId: string,
    questionId: string,
    note: string
  ) => {
    const key = `${notebookId}::${questionId}`;
    const existing = await db.savedQuestions.get(key);
    const updated: SavedQuestionRecord = {
      key,
      notebookId,
      questionId,
      savedAt: existing?.savedAt ?? Date.now(),
      note,
    };
    await db.savedQuestions.put(updated);
    mongoSync.putSaved(updated);
    setSavedRecords((prev) => {
      const others = prev.filter((r) => r.key !== key);
      return [...others, updated];
    });
  };

  // Mistakes management
  const handleToggleMastered = async (mistake: MistakeRecord) => {
    const updated = {
      ...mistake,
      mastered: !mistake.mastered,
      lastAttemptAt: Date.now(),
    };
    await db.mistakes.put(updated);
    mongoSync.putMistake(updated);
    await refreshAll();
  };

  const handleRemoveMistake = async (mistake: MistakeRecord) => {
    await db.mistakes.delete(mistake.key);
    mongoSync.deleteMistake(mistake.key);
    await refreshAll();
    showToast('Removed from Mistakes report.');
  };

  // Start Exam / Practice Session
  const handleOpenNotebook = (nb: Notebook, preferredMode: ExamMode = 'practice') => {
    const totalCount = nb.questionCount ?? nb.questions.length;
    if (totalCount === 0) {
      setGenerateState({
        open: true,
        title: nb.title,
        count: 100,
      });
      showToast('This notebook is empty — upload reference material to populate it.');
      return;
    }
    setSetupState({ notebook: nb, preferredMode });
  };

  const handleStartSession = async (config: {
    mode: ExamMode;
    shuffle: boolean;
    durationMinutes: number;
    marksPerQuestion: number;
    negativeFraction: number;
  }) => {
    if (!setupState) return;
    // Lazy-load ONLY this paper's questions when user taps Start!
    let nb = setupState.notebook;
    if (nb.questions.length === 0) {
      showToast('Loading paper...');
      const loaded = await loadNotebookWithQuestions(nb.id);
      if (!loaded || loaded.questions.length === 0) {
        showToast('Could not load questions. Check connection and try again.');
        return;
      }
      nb = loaded;
    }

    const refs: QuestionRef[] = nb.questions.map((q) => ({
      notebookId: nb.id,
      notebookTitle: nb.title,
      question: q,
    }));
    const orderedRefs = config.shuffle ? shuffleArray(refs) : refs;
    const firstKey = `${orderedRefs[0].notebookId}::${orderedRefs[0].question.id}`;

    // Replace only this notebook's prior paused session (keep all other papers intact!)
    const existingForNb = await db.inProgress.where('notebookId').equals(nb.id).toArray();
    for (const old of existingForNb) {
      await db.inProgress.delete(old.id);
      mongoSync.deleteInProgress(old.id);
    }

    const sessionId = `sess-${nb.id}`;
    const session: InProgressSession = {
      id: sessionId,
      notebookId: nb.id,
      notebookTitle: nb.title,
      studentName: 'Surya Nath',
      mode: config.mode,
      language: 'en',
      questionRefs: orderedRefs,
      answers: {
        [firstKey]: {
          selectedOptionId: null,
          markedForReview: false,
          visited: true,
        },
      },
      currentIndex: 0,
      startedAt: Date.now(),
      elapsedSec: 0,
      durationMinutes: config.durationMinutes,
      marksPerQuestion: config.marksPerQuestion,
      negativeFraction: config.negativeFraction,
      shuffleApplied: config.shuffle,
      updatedAt: Date.now(),
    };

    await db.inProgress.put(session);
    mongoSync.putInProgress(session);
    setInProgressList((prev) => [
      ...prev.filter((p) => p.notebookId !== nb.id && p.id !== session.id),
      session,
    ]);
    setSetupState(null);
    setActiveResult(null);
    setActiveSession(session);
  };

  const handleResumeSession = async (savedSession: InProgressSession) => {
    let full: InProgressSession | null = savedSession;
    if (!savedSession.questionRefs?.length) {
      showToast('Resuming paper...');
      full = await loadInProgressWithRefs(savedSession.id);
    }
    if (!full || !full.questionRefs?.length) {
      showToast('Could not restore saved session. Try starting from scratch.');
      return;
    }
    setSetupState(null);
    setActiveResult(null);
    setActiveSession(full);
  };

  const handleStartCustomPractice = async (title: string, refs: QuestionRef[]) => {
    if (refs.length === 0) return;
    const firstKey = `${refs[0].notebookId}::${refs[0].question.id}`;
    const session: InProgressSession = {
      id: `sess-custom-${Date.now().toString(36)}`,
      notebookId: 'custom-drill',
      notebookTitle: title,
      studentName: 'Surya Nath',
      mode: 'practice',
      language: 'en',
      isMistakeRetry: title.toLowerCase().includes('wrong') || title.toLowerCase().includes('mistake'),
      questionRefs: refs,
      answers: {
        [firstKey]: {
          selectedOptionId: null,
          markedForReview: false,
          visited: true,
        },
      },
      currentIndex: 0,
      startedAt: Date.now(),
      elapsedSec: 0,
      durationMinutes: Math.max(10, refs.length),
      marksPerQuestion: 3,
      negativeFraction: 1 / 3,
      shuffleApplied: false,
      updatedAt: Date.now(),
    };

    await db.inProgress.put(session);
    mongoSync.putInProgress(session);
    setInProgressList((prev) => [...prev, session]);
    setActiveResult(null);
    setActiveSession(session);
  };

  const handleUpdateSession = async (updated: InProgressSession) => {
    setActiveSession(updated);
    setInProgressList((prev) => [
      ...prev.filter((p) => p.id !== updated.id),
      updated,
    ]);
    await db.inProgress.put(updated);
    mongoSync.putInProgress(updated);
  };

  const handlePracticeCheck = async (
    ref: QuestionRef,
    selectedOptionId: 'A' | 'B' | 'C' | 'D'
  ) => {
    await recordSingleMistakeOrCorrect(ref, selectedOptionId);
    const mk = await db.mistakes.toArray();
    setMistakes(mk);
  };

  const handleSubmitExam = async (session: InProgressSession) => {
    const attempt = computeAttemptResult({
      id: `att-${Date.now().toString(36)}`,
      notebookId: session.notebookId,
      notebookTitle: session.notebookTitle,
      studentName: session.studentName,
      mode: session.mode,
      isMistakeRetry: session.isMistakeRetry,
      questionRefs: session.questionRefs,
      answers: session.answers,
      startedAt: session.startedAt,
      timeTakenSec: Math.max(1, session.elapsedSec),
      durationMinutes: session.durationMinutes,
      marksPerQuestion: session.marksPerQuestion,
      negativeFraction: session.negativeFraction,
    });

    await db.attempts.put(attempt);
    mongoSync.putAttempt(attempt);
    await recordMistakesFromAnswers(
      session.questionRefs,
      session.answers,
      attempt.completedAt ?? Date.now(),
      session.mode === 'practice'
    );
    await db.inProgress.delete(session.id);
    mongoSync.deleteInProgress(session.id);
    setActiveSession(null);
    setInProgressList((prev) => prev.filter((p) => p.id !== session.id));
    setActiveResult(attempt);
    await refreshAll();
  };

  const handleExitKeepProgress = async (session: InProgressSession) => {
    const saved = { ...session, updatedAt: Date.now() };
    await db.inProgress.put(saved);
    mongoSync.putInProgress(saved);
    setInProgressList((prev) => [
      ...prev.filter((p) => p.id !== saved.id),
      saved,
    ]);
    setActiveSession(null);
    showToast('Progress saved.');
  };

  const handleRetryWrongFromResult = (att: ExamAttempt) => {
    const refs = (att.questionSnapshots ?? []).filter((ref) => {
      const key = `${ref.notebookId}::${ref.question.id}`;
      const selected =
        att.answers[key]?.selectedOptionId ??
        att.answers[ref.question.id]?.selectedOptionId ??
        null;
      return Boolean(selected) && selected !== ref.question.correctOptionId;
    });
    void handleStartCustomPractice(`Retry Wrong — ${att.notebookTitle}`, refs);
  };

  const handleRetakeFromResult = (att: ExamAttempt) => {
    const nb = notebooks.find((n) => n.id === att.notebookId);
    if (nb) {
      setActiveResult(null);
      setSetupState({ notebook: nb, preferredMode: att.mode });
    } else if (att.questionSnapshots?.length) {
      void handleStartCustomPractice(att.notebookTitle, att.questionSnapshots);
    }
  };

  const handleRunCommand = (cmd: CommandTemplate) => {
    setGenerateState({
      open: true,
      count: cmd.questionCount,
      title: '',
      extraPrompt:
        cmd.id === 'verify-rules'
          ? 'Focus on latest Government amendments, OMs, statutory timelines, and commonly confused thresholds.'
          : cmd.id === 'revise-deep'
            ? 'Focus on tricky distinctions, exceptions, and contrast between similar rules.'
            : '',
    });
  };

  const handleExportBackup = async () => {
    const json = await exportFullBackup();
    downloadJsonFile(
      `prepnotes-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json
    );
    showToast('Full backup exported.');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const summary = await importFullBackup(text);
      void pushAllLocalToMongo();
      await refreshAll();
      showToast(
        `Restored ${summary.notebooks} papers, ${summary.folders} folders & ${summary.attempts} attempts.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup restore failed.');
    }
  };

  // Pull latest deletions/updates from MongoDB when switching views
  useEffect(() => {
    if (!ready || !authenticated) return;
    if (nav === 'mistakes' || nav === 'saved' || nav === 'reports' || nav === 'documents') {
      void syncStartupWithMongo().then((h) => setMongoHealth(h));
    }
  }, [nav, ready, authenticated]);

  // Lazy-load ONLY the notebooks referenced in Saved or Mistakes when user visits those tabs
  useEffect(() => {
    if (!ready || !authenticated) return;
    if (nav !== 'saved' && nav !== 'mistakes') return;
    const neededIds = new Set<string>();
    const source = nav === 'saved' ? savedRecords : mistakes;
    for (const item of source) {
      const nb = notebooks.find((n) => n.id === item.notebookId);
      if (!nb || nb.questions.length === 0) {
        neededIds.add(item.notebookId);
      }
    }
    if (neededIds.size === 0) return;
    void (async () => {
      await Promise.all([...neededIds].map((id) => loadNotebookWithQuestions(id)));
      await refreshAll();
    })();
  }, [nav, ready, authenticated, savedRecords, mistakes, notebooks, refreshAll]);

  const lazyFallback = (
    <div className="flex flex-1 items-center justify-center bg-white py-20 text-[13.5px] font-medium text-slate-400">
      Loading...
    </div>
  );

  // Render Login immediately as soon as auth check finishes (never wait on papers/Atlas!)
  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f6f8]">
        <div className="text-[14px] font-medium text-slate-500">
          Loading PrepNotes...
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return <LoginPage onLogin={handleLogin} />;
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-[14px] font-medium text-slate-500">
          Opening workspace...
        </div>
      </div>
    );
  }

  // Fullscreen Exam / Practice runner
  if (activeSession) {
    return (
      <>
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-white text-[14px] text-slate-500">Opening paper...</div>}>
          <ExamRunner
            session={activeSession}
            savedMap={savedMap}
            onUpdateSession={(s) => void handleUpdateSession(s)}
            onToggleSave={(nbId, qId) => void handleToggleSave(nbId, qId)}
            onUpdateNote={(nbId, qId, note) => void handleUpdateNote(nbId, qId, note)}
            onPracticeCheck={(ref, opt) => void handlePracticeCheck(ref, opt)}
            onSubmitExam={(s) => void handleSubmitExam(s)}
            onExitKeepProgress={(s) => void handleExitKeepProgress(s)}
          />
        </Suspense>
        {toast && (
          <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-[13px] font-medium text-white shadow-lg no-print">
            {toast}
          </div>
        )}
      </>
    );
  }

  // Fullscreen Result Scorecard & Solution Review
  if (activeResult) {
    return (
      <>
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-white text-[14px] text-slate-500">Loading scorecard...</div>}>
          <ResultView
            attempt={activeResult}
            savedMap={savedMap}
            onToggleSave={(nbId, qId) => void handleToggleSave(nbId, qId)}
            onRetryWrong={() => handleRetryWrongFromResult(activeResult)}
            onRetakeFull={() => handleRetakeFromResult(activeResult)}
            onBackHome={() => {
              setActiveResult(null);
              setNav('documents');
            }}
          />
        </Suspense>
        {toast && (
          <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-[13px] font-medium text-white shadow-lg no-print">
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-white">
      <Sidebar
        active={nav}
        onSelect={setNav}
        savedCount={savedRecords.length}
        unmasteredMistakeCount={unmasteredMistakeCount}
        studentName={settings.studentName}
        daysLeft={daysLeft}
        hasApiKey={Boolean(settings.geminiApiKey)}
        onOpenSettings={() => {
          setSettingsOpen(true);
          void syncStartupWithMongo().then((h) => setMongoHealth(h));
        }}
        onLogout={() => void handleLogout()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {nav === 'documents' && (
        <HomeDocuments
          folders={folders}
          notebooks={notebooks}
          attempts={attempts}
          currentFolderId={currentFolderId}
          studentName={settings.studentName}
          daysLeft={daysLeft}
          inProgressByNotebook={inProgressByNotebook}
          onChangeFolder={setCurrentFolderId}
          onOpenNotebook={handleOpenNotebook}
          onToggleStarFolder={(f) => void handleToggleStarFolder(f)}
          onToggleStarNotebook={(n) => void handleToggleStarNotebook(n)}
          onRenameFolder={(f) => setRenameTarget({ type: 'folder', item: f })}
          onRenameNotebook={(n) => setRenameTarget({ type: 'notebook', item: n })}
          onMoveNotebook={(n, fId) => void handleMoveNotebook(n, fId)}
          onExportNotebook={handleExportNotebook}
          onDeleteFolder={(f) => void handleDeleteFolder(f)}
          onDeleteNotebook={(n) => void handleDeleteNotebook(n)}
          onNewFolder={() => setNewFolderOpen(true)}
          onNewNotebook={() => setNewNotebookOpen(true)}
          onOpenGenerate={() => setGenerateState({ open: true, count: 100 })}
          onImportJsonFile={(file) => void handleImportJsonFile(file)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
      )}

      {nav === 'saved' && (
        <SavedView
          notebooks={notebooks}
          savedRecords={savedRecords}
          onToggleSave={(nbId, qId) => void handleToggleSave(nbId, qId)}
          onUpdateNote={(nbId, qId, note) => void handleUpdateNote(nbId, qId, note)}
          onPracticeRefs={(title, refs) => void handleStartCustomPractice(title, refs)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
      )}

      {nav === 'mistakes' && (
        <MistakesView
          notebooks={notebooks}
          mistakes={mistakes}
          savedMap={savedMap}
          studentName={settings.studentName}
          onToggleSave={(nbId, qId) => void handleToggleSave(nbId, qId)}
          onToggleMastered={(m) => void handleToggleMastered(m)}
          onRemoveMistake={(m) => void handleRemoveMistake(m)}
          onPracticeRefs={(title, refs) => void handleStartCustomPractice(title, refs)}
          onCopyForReviseDeep={(text) => {
            void navigator.clipboard.writeText(`/revise-deep\n\n${text}`);
            showToast('Copied wrong questions with /revise-deep prompt!');
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
      )}

      {nav === 'reports' && (
        <Suspense fallback={lazyFallback}>
          <ReportsView
            attempts={attempts}
            studentName={settings.studentName}
            onViewAttempt={async (att) => {
              const full =
                att.questionSnapshots?.length
                  ? att
                  : await loadAttemptWithSnapshots(att.id);
              setActiveResult(full ?? att);
            }}
            onDeleteAttempt={async (att) => {
              if (!window.confirm(`Delete attempt for "${att.notebookTitle}"?`)) return;
              await db.attempts.delete(att.id);
              mongoSync.deleteAttempt(att.id);
              await refreshAll();
              showToast('Attempt deleted.');
            }}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        </Suspense>
      )}

      {nav === 'commands' && (
        <Suspense fallback={lazyFallback}>
          <CommandsView
            onCopyPrompt={(text, label) => {
              void navigator.clipboard.writeText(text);
              showToast(`Copied ${label} prompt!`);
            }}
            onRunCommand={handleRunCommand}
            onImportRawJson={(raw) => importRawPaperJson(raw, currentFolderId)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        </Suspense>
      )}

      {/* Modals */}
      {setupState && (
        <ExamSetupModal
          notebook={setupState.notebook}
          studentName={settings.studentName}
          initialMode={setupState.preferredMode}
          savedSession={inProgressByNotebook[setupState.notebook.id] ?? null}
          onClose={() => setSetupState(null)}
          onResume={(session) => void handleResumeSession(session)}
          onStart={(cfg) => void handleStartSession(cfg)}
        />
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            key={settings.updatedAt ?? 0}
            settings={settings}
            mongoHealth={mongoHealth}
            onSyncMongo={async () => {
              const syncHealth = await syncStartupWithMongo();
              setMongoHealth(syncHealth);
              if (!syncHealth.connected) {
                const msg = syncHealth.reason || 'MongoDB not connected.';
                showToast(msg);
                return { ok: false, message: msg };
              }
              const result = await pushAllLocalToMongo();
              await refreshAll();
              showToast(result.message);
              return result;
            }}
            onSave={(updated) => void handleSaveSettings(updated)}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}

      {newFolderOpen && (
        <NewFolderModal
          parentId={currentFolderId}
          onClose={() => setNewFolderOpen(false)}
          onCreate={(f) => void handleCreateFolder(f)}
        />
      )}

      {newNotebookOpen && (
        <NewNotebookModal
          folderId={currentFolderId}
          onClose={() => setNewNotebookOpen(false)}
          onCreate={(nb) => void handleCreateNotebook(nb)}
        />
      )}

      {renameTarget && (
        <RenameModal
          label={renameTarget.type === 'folder' ? 'Folder' : 'Notebook'}
          initialValue={
            renameTarget.type === 'folder'
              ? renameTarget.item.name
              : renameTarget.item.title
          }
          onClose={() => setRenameTarget(null)}
          onSave={async (newName) => {
            if (renameTarget.type === 'folder') {
              const updated = {
                ...renameTarget.item,
                name: newName,
                updatedAt: Date.now(),
              };
              await db.folders.put(updated);
              mongoSync.putFolder(updated);
            } else {
              const full =
                renameTarget.item.questions.length > 0
                  ? renameTarget.item
                  : await loadNotebookWithQuestions(renameTarget.item.id);
              const updated = {
                ...(full ?? renameTarget.item),
                title: newName,
                updatedAt: Date.now(),
              };
              await db.notebooks.put(updated);
              mongoSync.putNotebook(updated);
            }
            await refreshAll();
            showToast('Renamed successfully.');
          }}
        />
      )}

      {generateState.open && (
        <Suspense fallback={null}>
          <GenerateModal
            settings={settings}
            folders={folders}
            initialFolderId={currentFolderId}
            initialCount={generateState.count}
            initialTitle={generateState.title}
            initialExtraPrompt={generateState.extraPrompt}
            onClose={() => setGenerateState({ open: false })}
            onCreatedNotebook={(nb) => void handleCreateNotebook(nb)}
          />
        </Suspense>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-[13px] font-medium text-white shadow-lg no-print">
          {toast}
        </div>
      )}
    </div>
  );
}
