import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Lightbulb,
  Printer,
  RotateCcw,
  User,
  XCircle,
} from 'lucide-react';
import type { ExamAttempt, SavedQuestionRecord } from '../types/schema';
import { SYLLABUS_MAP } from '../data/syllabus';
import { formatDuration, formatPenalty, roundScore } from '../services/scoring';

interface ResultViewProps {
  attempt: ExamAttempt;
  savedMap: Record<string, SavedQuestionRecord>;
  onToggleSave: (notebookId: string, questionId: string) => void;
  onRetryWrong: () => void;
  onRetakeFull: () => void;
  onBackHome: () => void;
}

type ReviewFilter = 'all' | 'wrong' | 'correct' | 'skipped' | 'saved';

export function ResultView({
  attempt,
  savedMap,
  onToggleSave,
  onRetryWrong,
  onRetakeFull,
  onBackHome,
}: ResultViewProps) {
  const [filter, setFilter] = useState<ReviewFilter>(
    attempt.wrongCount > 0 ? 'wrong' : 'all'
  );

  const penaltyPerWrong = roundScore(
    attempt.marksPerQuestion * attempt.negativeFraction
  );
  const scorePercent =
    attempt.maxScore > 0
      ? roundScore(Math.max(0, (attempt.score / attempt.maxScore) * 100))
      : 0;

  const chartData = useMemo(() => {
    return Object.entries(attempt.categoryStats).map(([cat, s]) => ({
      name: SYLLABUS_MAP[cat as keyof typeof SYLLABUS_MAP]?.shortLabel ?? cat,
      Accuracy:
        s.correct + s.wrong > 0
          ? Math.round((s.correct / (s.correct + s.wrong)) * 100)
          : 0,
      Correct: s.correct,
      Wrong: s.wrong,
      Skipped: s.skipped,
    }));
  }, [attempt.categoryStats]);

  const refs = useMemo(
    () => attempt.questionSnapshots ?? [],
    [attempt.questionSnapshots]
  );

  const filteredRefs = useMemo(() => {
    return refs.filter((ref) => {
      const key = `${ref.notebookId}::${ref.question.id}`;
      const selected =
        attempt.answers[key]?.selectedOptionId ??
        attempt.answers[ref.question.id]?.selectedOptionId ??
        null;
      if (filter === 'wrong')
        return Boolean(selected) && selected !== ref.question.correctOptionId;
      if (filter === 'correct') return selected === ref.question.correctOptionId;
      if (filter === 'skipped') return !selected;
      if (filter === 'saved') return Boolean(savedMap[key]);
      return true;
    });
  }, [attempt.answers, filter, refs, savedMap]);

  return (
    <div className="min-h-screen bg-[#f8f9fb] pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur no-print">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-8">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-1 rounded-full px-3 py-1.5 text-[13.5px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"
          >
            <ChevronLeft className="h-4 w-4" /> Documents
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" /> Print / PDF
            </button>
            <button
              type="button"
              onClick={onRetakeFull}
              className="hidden rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 sm:block"
            >
              Retake
            </button>
            {attempt.wrongCount > 0 && (
              <button
                type="button"
                onClick={onRetryWrong}
                className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#245cd1]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retry Wrong ({attempt.wrongCount})
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="print-container mx-auto max-w-5xl space-y-6 px-4 pt-7 sm:px-8">
        {/* Scorecard Hero */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-[#2f6fed]">
                  <User className="h-3.5 w-3.5" /> {attempt.studentName}
                </span>
                <span>{attempt.mode === 'exam' ? 'Timed Exam' : 'Practice'}</span>
                <span>·</span>
                <span>
                  {new Date(attempt.completedAt ?? attempt.startedAt).toLocaleString(
                    'en-IN',
                    {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }
                  )}
                </span>
              </div>
              <h1 className="mt-2 text-[24px] font-bold tracking-tight text-slate-950 sm:text-[28px]">
                {attempt.notebookTitle}
              </h1>
              <p className="mt-1 text-[12.5px] text-slate-500">
                Marking scheme: +{attempt.marksPerQuestion} right · −
                {formatPenalty(attempt.marksPerQuestion, attempt.negativeFraction)}{' '}
                wrong (⅓ negative) · Skipped: 0
              </p>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">
                Net Score
              </div>
              <div className="mt-0.5 text-[36px] font-bold leading-none text-slate-950">
                {attempt.score}
                <span className="text-[18px] font-medium text-slate-400">
                  {' '}
                  / {attempt.maxScore}
                </span>
              </div>
              <div className="mt-1 text-[12.5px] font-medium text-[#2f6fed]">
                {scorePercent}% score · {attempt.accuracyPercent}% accuracy
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-emerald-50/70 p-3.5">
              <div className="text-[11.5px] font-semibold text-emerald-700">
                Correct (+{roundScore(attempt.correctCount * attempt.marksPerQuestion)})
              </div>
              <div className="mt-1 text-[24px] font-bold text-emerald-800">
                {attempt.correctCount}
              </div>
            </div>
            <div className="rounded-xl bg-rose-50/70 p-3.5">
              <div className="text-[11.5px] font-semibold text-rose-700">
                Wrong (−{roundScore(attempt.wrongCount * penaltyPerWrong)})
              </div>
              <div className="mt-1 text-[24px] font-bold text-rose-800">
                {attempt.wrongCount}
              </div>
            </div>
            <div className="rounded-xl bg-slate-100/80 p-3.5">
              <div className="text-[11.5px] font-semibold text-slate-600">
                Skipped (0)
              </div>
              <div className="mt-1 text-[24px] font-bold text-slate-800">
                {attempt.skippedCount}
              </div>
            </div>
            <div className="rounded-xl bg-blue-50/70 p-3.5">
              <div className="flex items-center gap-1 text-[11.5px] font-semibold text-[#2f6fed]">
                <Clock className="h-3.5 w-3.5" /> Time Taken
              </div>
              <div className="mt-1 text-[24px] font-bold text-slate-900">
                {formatDuration(attempt.timeTakenSec)}
              </div>
            </div>
          </div>
        </section>

        {/* Subject-wise Accuracy Bar Chart */}
        {chartData.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs print-break-inside-avoid">
            <h2 className="text-[16px] font-bold text-slate-900">
              Topic-wise Accuracy Breakdown
            </h2>
            <div className="mt-4 h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #e2e8f0',
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="Accuracy"
                    fill="#2f6fed"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        {/* Detailed Question-by-Question Review */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[18px] font-bold text-slate-950">
              Detailed Solutions ({filteredRefs.length})
            </h2>
            <div className="flex flex-wrap gap-1.5 no-print">
              {(
                [
                  ['all', `All (${refs.length})`],
                  ['wrong', `Wrong (${attempt.wrongCount})`],
                  ['correct', `Correct (${attempt.correctCount})`],
                  ['skipped', `Skipped (${attempt.skippedCount})`],
                  ['saved', 'Saved'],
                ] as Array<[ReviewFilter, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`rounded-full px-3 py-1.5 text-[12.5px] font-medium transition ${
                    filter === id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredRefs.map((ref, idx) => {
            const q = ref.question;
            const key = `${ref.notebookId}::${q.id}`;
            const selected =
              attempt.answers[key]?.selectedOptionId ??
              attempt.answers[q.id]?.selectedOptionId ??
              null;
            const right = selected === q.correctOptionId;
            const skipped = !selected;
            const saved = Boolean(savedMap[key]);

            return (
              <article
                key={key}
                className="print-break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[12px] font-semibold text-slate-700">
                      Q{q.number ?? idx + 1}
                    </span>
                    {right ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                      </span>
                    ) : skipped ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11.5px] font-semibold text-slate-600">
                        Skipped
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-rose-700">
                        <XCircle className="h-3.5 w-3.5" /> Wrong (chose {selected})
                      </span>
                    )}
                    {q.subtopic && (
                      <span className="text-[12px] text-slate-500">{q.subtopic}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleSave(ref.notebookId, q.id)}
                    className={`no-print flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-medium ${
                      saved
                        ? 'border-blue-200 bg-blue-50 text-[#2f6fed]'
                        : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <Bookmark
                      className="h-3.5 w-3.5"
                      fill={saved ? '#2f6fed' : 'none'}
                    />
                    {saved ? 'Saved' : 'Save'}
                  </button>
                </div>

                <p className="whitespace-pre-line text-[15px] font-medium leading-relaxed text-slate-950">
                  {q.stem}
                </p>
                {q.stemHi && (
                  <p className="hindi-text mt-1.5 whitespace-pre-line text-[13.5px] text-slate-500">
                    {q.stemHi}
                  </p>
                )}

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const isAns = opt.id === q.correctOptionId;
                    const isChosen = opt.id === selected;
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-xl border px-3 py-2 text-[13px] ${
                          isAns
                            ? 'border-emerald-400 bg-emerald-50/70 font-medium text-emerald-950'
                            : isChosen
                              ? 'border-rose-300 bg-rose-50/60 text-rose-900'
                              : 'border-slate-100 bg-slate-50/60 text-slate-700'
                        }`}
                      >
                        <span className="mr-1.5 font-bold">({opt.id})</span>
                        {opt.text}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-[13.5px] leading-relaxed text-slate-800">
                  <div className="font-semibold text-slate-900">
                    Detailed Solution (Answer: {q.correctOptionId})
                  </div>
                  <p className="whitespace-pre-line">{q.explanation}</p>
                  {q.explanationHi && (
                    <p className="hindi-text whitespace-pre-line border-t border-slate-200/70 pt-2 text-[13px] text-slate-600">
                      {q.explanationHi}
                    </p>
                  )}
                  {q.wrongOptionsNote && (
                    <p className="text-[12.5px] text-slate-600">
                      <span className="font-semibold text-slate-800">
                        Other options:{' '}
                      </span>
                      {q.wrongOptionsNote}
                    </p>
                  )}
                  {q.revisionTip && (
                    <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
                      <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>{q.revisionTip}</span>
                    </div>
                  )}
                  {q.sourceCitation && (
                    <div className="text-[11.5px] text-slate-500">
                      Source: {q.sourceCitation}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
