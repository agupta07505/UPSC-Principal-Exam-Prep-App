import { z } from 'zod';

export const SyllabusCategorySchema = z.enum([
  'gk-current',
  'languages',
  'reasoning-quant',
  'educational-policies',
  'management-finance',
  'office-procedure',
  'pedagogy-evaluation',
  'digital-literacy',
]);

export type SyllabusCategory = z.infer<typeof SyllabusCategorySchema>;

export const DifficultySchema = z.enum(['easy', 'medium', 'hard']);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const QuestionTypeSchema = z.enum([
  'single',
  'statement',
  'assertion-reason',
  'match',
  'scenario',
]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const OptionSchema = z.object({
  id: z.enum(['A', 'B', 'C', 'D']),
  text: z.string().min(1),
  textHi: z.string().optional(),
});

export const QuestionSchema = z.object({
  id: z.string().min(1),
  number: z.number().int().positive().optional(),
  category: SyllabusCategorySchema,
  subtopic: z.string().optional(),
  type: QuestionTypeSchema.default('single'),
  difficulty: DifficultySchema.default('medium'),
  stem: z.string().min(1),
  stemHi: z.string().optional(),
  options: z.array(OptionSchema).length(4),
  correctOptionId: z.enum(['A', 'B', 'C', 'D']),
  explanation: z.string().min(1),
  explanationHi: z.string().optional(),
  wrongOptionsNote: z.string().optional(),
  sourceCitation: z.string().optional(),
  verifiedDate: z.string().optional(),
  tags: z.array(z.string()).default([]),
  highYield: z.boolean().default(true),
  revisionTip: z.string().optional(),
});

export type Question = z.infer<typeof QuestionSchema>;

export const CoverStyleSchema = z.enum([
  'geometric-white',
  'ruled-navy',
  'academic-cream',
  'minimal-blue',
  'emerald-grid',
  'slate-lines',
]);
export type CoverStyle = z.infer<typeof CoverStyleSchema>;

export const FolderColorSchema = z.enum([
  'blue',
  'yellow',
  'mint',
  'lavender',
  'peach',
]);
export type FolderColor = z.infer<typeof FolderColorSchema>;

export const FolderIconSchema = z.enum([
  'book',
  'landmark',
  'file',
  'graduation',
  'laptop',
  'calculator',
  'shield',
  'sparkles',
]);
export type FolderIcon = z.infer<typeof FolderIconSchema>;

export const FolderSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: FolderColorSchema.default('blue'),
  icon: FolderIconSchema.default('book'),
  parentId: z.string().nullable().default(null),
  starred: z.boolean().default(false),
  createdAt: z.number(),
  updatedAt: z.number(),
  description: z.string().optional(),
});
export type Folder = z.infer<typeof FolderSchema>;

export const ExamConfigSchema = z.object({
  durationMinutes: z.number().int().positive().default(120),
  marksPerQuestion: z.number().positive().default(2.5),
  negativeFraction: z.number().min(0).max(1).default(1 / 3),
  bilingual: z.boolean().default(true),
});
export type ExamConfig = z.infer<typeof ExamConfigSchema>;

export const NotebookSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  folderId: z.string().nullable().default(null),
  coverStyle: CoverStyleSchema.default('geometric-white'),
  starred: z.boolean().default(false),
  isSample: z.boolean().default(false),
  sourceMaterialName: z.string().optional(),
  examConfig: ExamConfigSchema.default({
    durationMinutes: 120,
    marksPerQuestion: 2.5,
    negativeFraction: 1 / 3,
    bilingual: true,
  }),
  questions: z.array(QuestionSchema),
  questionCount: z.number().int().nonnegative().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type Notebook = z.infer<typeof NotebookSchema>;

/** Compact import payload validated via Zod when importing JSON or Gemini output */
export const ImportPaperPayloadSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  sourceMaterialName: z.string().optional(),
  coverStyle: CoverStyleSchema.optional(),
  examConfig: ExamConfigSchema.partial().optional(),
  questions: z.array(QuestionSchema).min(1),
});
export type ImportPaperPayload = z.infer<typeof ImportPaperPayloadSchema>;

export interface SavedQuestionRecord {
  key: string; // `${notebookId}::${questionId}`
  notebookId: string;
  questionId: string;
  savedAt: number;
  note: string;
}

export interface MistakeRecord {
  key: string; // `${notebookId}::${questionId}`
  notebookId: string;
  questionId: string;
  notebookTitle: string;
  category: SyllabusCategory;
  wrongCount: number;
  rightAfterWrongCount: number;
  lastSelectedOptionId: 'A' | 'B' | 'C' | 'D';
  correctOptionId: 'A' | 'B' | 'C' | 'D';
  lastAttemptAt: number;
  mastered: boolean;
}

export interface AnswerEntry {
  selectedOptionId: 'A' | 'B' | 'C' | 'D' | null;
  markedForReview: boolean;
  visited: boolean;
  checkedInPractice?: boolean;
  timeSpentSec?: number;
}

export type ExamMode = 'practice' | 'exam';
export type LanguageView = 'both' | 'en' | 'hi';

export interface ExamAttempt {
  id: string;
  notebookId: string;
  notebookTitle: string;
  studentName: string;
  mode: ExamMode;
  isMistakeRetry?: boolean;
  questionIds: string[];
  /** Snapshot of questions if this was a custom/mixed retry quiz */
  questionSnapshots?: Array<{ notebookId: string; notebookTitle: string; question: Question }>;
  answers: Record<string, AnswerEntry>;
  startedAt: number;
  completedAt: number | null;
  timeTakenSec: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeFraction: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  score: number;
  maxScore: number;
  accuracyPercent: number;
  categoryStats: Record<
    string,
    { total: number; correct: number; wrong: number; skipped: number }
  >;
}

export interface AppSettings {
  id: 'default';
  studentName: string;
  examDate: string; // YYYY-MM-DD
  examTitle: string;
  geminiApiKey: string;
  geminiModel: string;
  defaultLanguage: LanguageView;
  defaultBatchSize: number;
  hasOnboardedName: boolean;
  updatedAt?: number;
}

export interface InProgressSession {
  id: string;
  notebookId: string;
  notebookTitle: string;
  studentName: string;
  mode: ExamMode;
  language: LanguageView;
  isMistakeRetry?: boolean;
  questionRefs: Array<{ notebookId: string; notebookTitle: string; question: Question }>;
  totalQuestions?: number;
  answeredCount?: number;
  answers: Record<string, AnswerEntry>;
  currentIndex: number;
  startedAt: number;
  elapsedSec: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeFraction: number;
  shuffleApplied: boolean;
  updatedAt: number;
}

export type NavSection =
  | 'documents'
  | 'saved'
  | 'mistakes'
  | 'reports'
  | 'commands';
