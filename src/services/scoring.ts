import type { AnswerEntry, ExamAttempt, Question } from '../types/schema';

export interface QuestionRef {
  notebookId: string;
  notebookTitle: string;
  question: Question;
}

export function roundScore(val: number): number {
  return Math.round(val * 100) / 100;
}

export function formatPenalty(marksPerQuestion: number, negativeFraction: number): string {
  const penalty = marksPerQuestion * negativeFraction;
  if (Number.isInteger(roundScore(penalty))) {
    return `${roundScore(penalty)}`;
  }
  return penalty.toFixed(2);
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRelativeDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function computeAttemptResult(params: {
  id: string;
  notebookId: string;
  notebookTitle: string;
  studentName: string;
  mode: 'practice' | 'exam';
  isMistakeRetry?: boolean;
  questionRefs: QuestionRef[];
  answers: Record<string, AnswerEntry>;
  startedAt: number;
  timeTakenSec: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeFraction: number;
}): ExamAttempt {
  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;
  const categoryStats: Record<
    string,
    { total: number; correct: number; wrong: number; skipped: number }
  > = {};

  for (const ref of params.questionRefs) {
    const q = ref.question;
    const key = `${ref.notebookId}::${q.id}`;
    const entry = params.answers[key] ?? params.answers[q.id];
    const selected = entry?.selectedOptionId ?? null;

    if (!categoryStats[q.category]) {
      categoryStats[q.category] = { total: 0, correct: 0, wrong: 0, skipped: 0 };
    }
    categoryStats[q.category].total += 1;

    if (!selected) {
      skippedCount += 1;
      categoryStats[q.category].skipped += 1;
    } else if (selected === q.correctOptionId) {
      correctCount += 1;
      categoryStats[q.category].correct += 1;
    } else {
      wrongCount += 1;
      categoryStats[q.category].wrong += 1;
    }
  }

  const totalQuestions = params.questionRefs.length;
  const maxScore = roundScore(totalQuestions * params.marksPerQuestion);
  const rawScore =
    correctCount * params.marksPerQuestion -
    wrongCount * (params.marksPerQuestion * params.negativeFraction);
  const score = roundScore(rawScore);
  const attempted = correctCount + wrongCount;
  const accuracyPercent =
    attempted > 0 ? roundScore((correctCount / attempted) * 100) : 0;

  return {
    id: params.id,
    notebookId: params.notebookId,
    notebookTitle: params.notebookTitle,
    studentName: params.studentName.trim() || 'Student',
    mode: params.mode,
    isMistakeRetry: params.isMistakeRetry,
    questionIds: params.questionRefs.map((r) => r.question.id),
    questionSnapshots: params.questionRefs,
    answers: params.answers,
    startedAt: params.startedAt,
    completedAt: Date.now(),
    timeTakenSec: params.timeTakenSec,
    durationMinutes: params.durationMinutes,
    marksPerQuestion: params.marksPerQuestion,
    negativeFraction: params.negativeFraction,
    totalQuestions,
    correctCount,
    wrongCount,
    skippedCount,
    score,
    maxScore,
    accuracyPercent,
    categoryStats,
  };
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
