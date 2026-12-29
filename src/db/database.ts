import Dexie, { type Table } from 'dexie';
import {
  ImportPaperPayloadSchema,
  type AppSettings,
  type ExamAttempt,
  type Folder,
  type InProgressSession,
  type MistakeRecord,
  type Notebook,
  type SavedQuestionRecord,
} from '../types/schema';
import { OFFICIAL_EXAM_INFO } from '../data/syllabus';
import type { QuestionRef } from '../services/scoring';
import { mongoSync } from './mongoSync';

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
 * Auto-discover any verified paper JSON files dropped into src/data/papers/*.json
 * (for example, generated via `/create-100q` in chat!).
 */
const bundledPaperModules = import.meta.glob('../data/papers/*.json', {
  eager: true,
}) as Record<string, { default?: unknown } | unknown>;

function slugFromPath(filePath: string): string {
  const base = filePath.split('/').pop() ?? 'paper';
  return base.replace(/\.json$/i, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
}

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

  // Remove any previously seeded sample notebooks, folders, and related records
  const allNotebooks = await db.notebooks.toArray();
  const sampleIds = new Set(
    allNotebooks
      .filter((nb) => nb.isSample || SAMPLE_NOTEBOOK_IDS.includes(nb.id))
      .map((nb) => nb.id)
  );
  for (const id of SAMPLE_NOTEBOOK_IDS) sampleIds.add(id);

  for (const id of sampleIds) {
    await db.notebooks.delete(id);
    await db.savedQuestions.where('notebookId').equals(id).delete();
    await db.mistakes.where('notebookId').equals(id).delete();
    await db.attempts.where('notebookId').equals(id).delete();
    await db.inProgress.where('notebookId').equals(id).delete();
  }

  for (const fId of SAMPLE_FOLDER_IDS) {
    const insideCount = await db.notebooks.where('folderId').equals(fId).count();
    if (insideCount === 0) {
      await db.folders.delete(fId);
    }
  }

  // Also clear any leftover custom-drill sessions/attempts from deleted sample questions
  const validNotebookIds = new Set((await db.notebooks.toArray()).map((n) => n.id));
  for (const prog of await db.inProgress.toArray()) {
    const hasMissing = prog.questionRefs.some((r) => !validNotebookIds.has(r.notebookId));
    if (hasMissing) await db.inProgress.delete(prog.id);
  }
  for (const att of await db.attempts.toArray()) {
    if (
      att.isMistakeRetry ||
      (att.notebookId === 'custom-drill' && !validNotebookIds.has(att.notebookId)) ||
      (att.questionSnapshots ?? []).some((r) => sampleIds.has(r.notebookId))
    ) {
      await db.attempts.delete(att.id);
    }
  }

  // Sync any newly added JSON files in src/data/papers/*.json
  for (const [path, mod] of Object.entries(bundledPaperModules)) {
    const raw =
      mod && typeof mod === 'object' && 'default' in mod
        ? (mod as { default?: unknown }).default
        : mod;
    const parsed = ImportPaperPayloadSchema.safeParse(raw);
    if (!parsed.success) continue;

    const id = `bundled-${slugFromPath(path)}`;
    const existing = await db.notebooks.get(id);
    if (!existing) {
      const now = Date.now();
      await db.notebooks.put({
        id,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        folderId: null,
        coverStyle: parsed.data.coverStyle ?? 'minimal-blue',
        starred: false,
        isSample: false,
        sourceMaterialName: parsed.data.sourceMaterialName ?? path.split('/').pop(),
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
      });
    }
  }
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
  const [notebooks, folders, savedQuestions, mistakes, attempts, settings] =
    await Promise.all([
      db.notebooks.toArray(),
      db.folders.toArray(),
      db.savedQuestions.toArray(),
      db.mistakes.toArray(),
      db.attempts.toArray(),
      db.settings.get('default'),
    ]);

  // Never export raw Gemini API key in backup JSON for safety
  const safeSettings = settings
    ? { ...settings, geminiApiKey: '' }
    : undefined;

  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      notebooks,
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
  if (parsed.notebooks?.length) await db.notebooks.bulkPut(parsed.notebooks);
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
      geminiApiKey: current.geminiApiKey, // preserve local API key
      id: 'default',
    });
  }

  return {
    notebooks: parsed.notebooks?.length ?? 0,
    folders: parsed.folders?.length ?? 0,
    attempts: parsed.attempts?.length ?? 0,
  };
}
