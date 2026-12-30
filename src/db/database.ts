import Dexie, { type Table } from 'dexie';
import {
  ImportPaperPayloadSchema,
  type AppSettings,
  type CoverStyle,
  type ExamAttempt,
  type Folder,
  type InProgressSession,
  type MistakeRecord,
  type Notebook,
  type SavedQuestionRecord,
} from '../types/schema';
import { OFFICIAL_EXAM_INFO } from '../data/syllabus';
import foldersMetaJson from '../data/foldersMeta.json';
import papersMetaJson from '../data/papersMeta.json';
import type { QuestionRef } from '../services/scoring';
import { mongoSync } from './mongoSync';

interface FolderMetaEntry {
  id: string;
  name: string;
  color: Folder['color'];
  icon: Folder['icon'];
  parentId: string | null;
  starred: boolean;
  description?: string;
}

interface PaperMetaEntry {
  id: string;
  file: string;
  title: string;
  subtitle?: string;
  folderId?: string | null;
  sourceMaterialName?: string;
  coverStyle: CoverStyle;
  examConfig: Notebook['examConfig'];
  questionCount: number;
}

const FOLDERS_META = foldersMetaJson as FolderMetaEntry[];
const PAPERS_META = papersMetaJson as PaperMetaEntry[];

const SAMPLE_NOTEBOOK_IDS = [
  'nb-sample-high-yield',
  'nb-sample-gfr-ccs',
  'nb-sample-nep-pedagogy',
];

const SAMPLE_FOLDER_IDS = [
  'folder-policies',
  'folder-gfr',
  'folder-ccs',
  'folder-pedagogy',
];

class UPSCPrepNotesDB extends Dexie {
  notebooks!: Table<Notebook, string>;
  folders!: Table<Folder, string>;
  savedQuestions!: Table<SavedQuestionRecord, string>;
  mistakes!: Table<MistakeRecord, string>;
  attempts!: Table<ExamAttempt, string>;
  settings!: Table<AppSettings, string>;
  inProgress!: Table<InProgressSession, string>;

  constructor() {
    super('upsc_prepnotes_db');
    this.version(1).stores({
      notebooks: 'id, folderId, starred, updatedAt, createdAt',
      folders: 'id, parentId, starred, updatedAt, createdAt',
      savedQuestions: 'key, notebookId, questionId, savedAt',
      mistakes: 'key, notebookId, category, mastered, lastAttemptAt',
      attempts: 'id, notebookId, completedAt, startedAt',
      settings: 'id',
      inProgress: 'id, notebookId, updatedAt',
    });
  }
}

export const db = new UPSCPrepNotesDB();

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  studentName: 'Surya Nath',
  examDate: OFFICIAL_EXAM_INFO.examDate,
  examTitle: OFFICIAL_EXAM_INFO.title,
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  defaultLanguage: 'en',
  defaultBatchSize: 20,
  hasOnboardedName: true,
};

/**
 * LAZY paper loaders — NOT eager!
 * Keeps all 1,000 MCQs (~1.8 MB JSON) OUT of the initial JS bundle.
 * Each paper loads on demand ONLY when the user taps that notebook.
 */
const lazyPaperLoaders = import.meta.glob('../data/papers/*.json') as Record<
  string,
  () => Promise<{ default?: unknown } | unknown>
>;

export function getBundledPaperMeta(notebookId: string): PaperMetaEntry | undefined {
  return PAPERS_META.find((m) => m.id === notebookId);
}

/**
 * Fast, lightweight DB initialization — inserts ONLY tiny metadata shells
 * (questions: [], questionCount: 100) so the homepage renders in milliseconds!
 */
export async function initializeDatabase(): Promise<void> {
  const existingSettings = await db.settings.get('default');
  if (!existingSettings) {
    await db.settings.put(DEFAULT_SETTINGS);
  } else if (
    existingSettings.studentName !== 'Surya Nath' ||
    existingSettings.defaultLanguage !== 'en' ||
    !existingSettings.hasOnboardedName
  ) {
    await db.settings.put({
      ...existingSettings,
      studentName: 'Surya Nath',
      defaultLanguage: 'en',
      hasOnboardedName: true,
    });
  }

  // Clean up any legacy sample notebooks/folders if present
  const existingSample = await db.notebooks
    .filter((nb) => nb.isSample || SAMPLE_NOTEBOOK_IDS.includes(nb.id))
    .toArray();
  if (existingSample.length > 0) {
    for (const nb of existingSample) {
      await db.notebooks.delete(nb.id);
      await db.savedQuestions.where('notebookId').equals(nb.id).delete();
      await db.mistakes.where('notebookId').equals(nb.id).delete();
      await db.attempts.where('notebookId').equals(nb.id).delete();
      await db.inProgress.where('notebookId').equals(nb.id).delete();
    }
    for (const fId of SAMPLE_FOLDER_IDS) {
      if ((await db.notebooks.where('folderId').equals(fId).count()) === 0) {
        await db.folders.delete(fId);
      }
    }
  }

  // Seed bundled folders if not already present locally
  const now = Date.now();
  const foldersToPut: Folder[] = [];
  for (let i = 0; i < FOLDERS_META.length; i++) {
    const fMeta = FOLDERS_META[i];
    const existingFolder = await db.folders.get(fMeta.id);
    if (!existingFolder) {
      foldersToPut.push({
        ...fMeta,
        createdAt: now + i,
        updatedAt: now + i,
      });
    }
  }
  if (foldersToPut.length > 0) {
    await db.folders.bulkPut(foldersToPut);
  }

  // Seed ONLY tiny metadata shells (0 question bytes loaded on startup!)
  const shellsToPut: Notebook[] = [];
  for (let i = 0; i < PAPERS_META.length; i++) {
    const meta = PAPERS_META[i];
    const existing = await db.notebooks.get(meta.id);
    if (!existing) {
      shellsToPut.push({
        id: meta.id,
        title: meta.title,
        subtitle: meta.subtitle,
        folderId: meta.folderId ?? null,
        coverStyle: meta.coverStyle,
        starred: false,
        isSample: false,
        sourceMaterialName: meta.sourceMaterialName,
        examConfig: meta.examConfig,
        questions: [],
        questionCount: meta.questionCount,
        createdAt: now + i,
        updatedAt: now + i,
      });
    } else if (existing.questionCount === undefined) {
      shellsToPut.push({
        ...existing,
        questionCount:
          existing.questions.length > 0 ? existing.questions.length : meta.questionCount,
      });
    }
  }
  if (shellsToPut.length > 0) {
    await db.notebooks.bulkPut(shellsToPut);
  }
}

/**
 * Lazy-load a single notebook's full questions ONLY when tapped/opened!
 * Checks: local Dexie cache -> dynamic bundled JSON chunk -> MongoDB API.
 */
export async function loadNotebookWithQuestions(
  notebookId: string
): Promise<Notebook | null> {
  const existing = await db.notebooks.get(notebookId);
  if (existing && existing.questions.length > 0) {
    return existing;
  }

  // 1. Try lazy-loading the split bundled JSON chunk (super fast, ~30 KB gzipped)
  const meta = getBundledPaperMeta(notebookId);
  if (meta) {
    const loader = lazyPaperLoaders[`../data/papers/${meta.file}`];
    if (loader) {
      try {
        const mod = await loader();
        const raw =
          mod && typeof mod === 'object' && 'default' in mod
            ? (mod as { default?: unknown }).default
            : mod;
        const parsed = ImportPaperPayloadSchema.safeParse(raw);
        if (parsed.success) {
          const questions = parsed.data.questions.map((q, idx) => ({
            ...q,
            number: q.number ?? idx + 1,
          }));
          const hydrated: Notebook = {
            ...(existing ?? {
              id: meta.id,
              title: parsed.data.title,
              subtitle: parsed.data.subtitle,
              folderId: meta.folderId ?? null,
              coverStyle: parsed.data.coverStyle ?? meta.coverStyle,
              starred: false,
              isSample: false,
              sourceMaterialName: parsed.data.sourceMaterialName ?? meta.file,
              examConfig: meta.examConfig,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            }),
            questions,
            questionCount: questions.length,
          };
          await db.notebooks.put(hydrated);
          return hydrated;
        }
      } catch {
        // fall through to API fetch
      }
    }
  }

  // 2. Try fetching the single notebook from MongoDB API
  try {
    const res = await fetch(`/api/notebooks/${encodeURIComponent(notebookId)}`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (res.ok) {
      const doc = (await res.json()) as Notebook;
      const hydrated: Notebook = {
        ...doc,
        questionCount: doc.questions?.length ?? doc.questionCount ?? 0,
      };
      await db.notebooks.put(hydrated);
      return hydrated;
    }
  } catch {
    // ignore offline error
  }

  return existing ?? null;
}

/** Lazy-load full attempt (with questionSnapshots) only when opening a scorecard */
export async function loadAttemptWithSnapshots(
  attemptId: string
): Promise<ExamAttempt | null> {
  const existing = await db.attempts.get(attemptId);
  if (existing && existing.questionSnapshots?.length) {
    return existing;
  }
  try {
    const res = await fetch(`/api/attempts/${encodeURIComponent(attemptId)}`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (res.ok) {
      const doc = (await res.json()) as ExamAttempt;
      await db.attempts.put(doc);
      return doc;
    }
  } catch {
    // ignore offline error
  }
  return existing ?? null;
}

/** Lazy-load full paused session (with questionRefs & answers) only when clicking Resume */
export async function loadInProgressWithRefs(
  sessionId: string
): Promise<InProgressSession | null> {
  const existing = await db.inProgress.get(sessionId);
  if (existing && existing.questionRefs?.length) {
    return existing;
  }
  try {
    const res = await fetch(`/api/in-progress/${encodeURIComponent(sessionId)}`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (res.ok) {
      const doc = (await res.json()) as InProgressSession;
      await db.inProgress.put(doc);
      return doc;
    }
  } catch {
    // ignore offline error
  }
  return existing ?? null;
}

export async function recordMistakesFromAnswers(
  refs: QuestionRef[],
  answers: ExamAttempt['answers'],
  timestamp: number,
  skipAlreadyCheckedInPractice = false
): Promise<void> {
  for (const ref of refs) {
    const q = ref.question;
    const key = `${ref.notebookId}::${q.id}`;
    const entry = answers[key] ?? answers[q.id];
    if (skipAlreadyCheckedInPractice && entry?.checkedInPractice) continue;
    const selected = entry?.selectedOptionId ?? null;
    if (!selected) continue;

    const existing = await db.mistakes.get(key);
    if (selected !== q.correctOptionId) {
      const rec: MistakeRecord = {
        key,
        notebookId: ref.notebookId,
        questionId: q.id,
        notebookTitle: ref.notebookTitle,
        category: q.category,
        wrongCount: (existing?.wrongCount ?? 0) + 1,
        rightAfterWrongCount: existing?.rightAfterWrongCount ?? 0,
        lastSelectedOptionId: selected,
        correctOptionId: q.correctOptionId,
        lastAttemptAt: timestamp,
        mastered: false,
      };
      await db.mistakes.put(rec);
      mongoSync.putMistake(rec);
    } else if (existing) {
      const rec: MistakeRecord = {
        ...existing,
        rightAfterWrongCount: existing.rightAfterWrongCount + 1,
        lastAttemptAt: timestamp,
        mastered: true,
      };
      await db.mistakes.put(rec);
      mongoSync.putMistake(rec);
    }
  }
}

export async function recordSingleMistakeOrCorrect(
  ref: QuestionRef,
  selectedOptionId: 'A' | 'B' | 'C' | 'D'
): Promise<void> {
  const key = `${ref.notebookId}::${ref.question.id}`;
  const existing = await db.mistakes.get(key);
  const now = Date.now();
  if (selectedOptionId !== ref.question.correctOptionId) {
    const rec: MistakeRecord = {
      key,
      notebookId: ref.notebookId,
      questionId: ref.question.id,
      notebookTitle: ref.notebookTitle,
      category: ref.question.category,
      wrongCount: (existing?.wrongCount ?? 0) + 1,
      rightAfterWrongCount: existing?.rightAfterWrongCount ?? 0,
      lastSelectedOptionId: selectedOptionId,
      correctOptionId: ref.question.correctOptionId,
      lastAttemptAt: now,
      mastered: false,
    };
    await db.mistakes.put(rec);
    mongoSync.putMistake(rec);
  } else if (existing) {
    const rec: MistakeRecord = {
      ...existing,
      rightAfterWrongCount: existing.rightAfterWrongCount + 1,
      lastAttemptAt: now,
      mastered: true,
    };
    await db.mistakes.put(rec);
    mongoSync.putMistake(rec);
  }
}

export async function exportFullBackup(): Promise<string> {
  // Hydrate all notebooks before exporting backup
  const allNbs = await db.notebooks.toArray();
  const hydratedNotebooks: Notebook[] = [];
  for (const nb of allNbs) {
    const full = nb.questions.length > 0 ? nb : await loadNotebookWithQuestions(nb.id);
    if (full) hydratedNotebooks.push(full);
  }

  const [folders, savedQuestions, mistakes, attempts, settings] =
    await Promise.all([
      db.folders.toArray(),
      db.savedQuestions.toArray(),
      db.mistakes.toArray(),
      db.attempts.toArray(),
      db.settings.get('default'),
    ]);

  const safeSettings = settings
    ? { ...settings, geminiApiKey: '' }
    : undefined;

  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      notebooks: hydratedNotebooks,
      folders,
      savedQuestions,
      mistakes,
      attempts,
      settings: safeSettings,
    },
    null,
    2
  );
}

export async function importFullBackup(jsonStr: string): Promise<{
  notebooks: number;
  folders: number;
  attempts: number;
}> {
  const parsed = JSON.parse(jsonStr) as {
    notebooks?: Notebook[];
    folders?: Folder[];
    savedQuestions?: SavedQuestionRecord[];
    mistakes?: MistakeRecord[];
    attempts?: ExamAttempt[];
    settings?: Partial<AppSettings>;
  };

  if (parsed.folders?.length) await db.folders.bulkPut(parsed.folders);
  if (parsed.notebooks?.length) {
    await db.notebooks.bulkPut(
      parsed.notebooks.map((nb) => ({
        ...nb,
        questionCount: nb.questions?.length ?? nb.questionCount ?? 0,
      }))
    );
  }
  if (parsed.savedQuestions?.length) await db.savedQuestions.bulkPut(parsed.savedQuestions);
  if (parsed.mistakes?.length) await db.mistakes.bulkPut(parsed.mistakes);
  if (parsed.attempts?.length) await db.attempts.bulkPut(parsed.attempts);
  if (parsed.settings) {
    const current = (await db.settings.get('default')) ?? DEFAULT_SETTINGS;
    await db.settings.put({
      ...current,
      ...parsed.settings,
      studentName: 'Surya Nath',
      defaultLanguage: 'en',
      hasOnboardedName: true,
      geminiApiKey: current.geminiApiKey,
      id: 'default',
    });
  }

  return {
    notebooks: parsed.notebooks?.length ?? 0,
    folders: parsed.folders?.length ?? 0,
    attempts: parsed.attempts?.length ?? 0,
  };
}
