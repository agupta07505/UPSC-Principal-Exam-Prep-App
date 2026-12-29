import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  ChevronRight,
  Clock,
  Menu,
  Settings,
  Trash2,
} from 'lucide-react';
import type { ExamAttempt } from '../types/schema';
import { SYLLABUS_MAP } from '../data/syllabus';
import { formatDuration, roundScore } from '../services/scoring';

interface ReportsViewProps {
  attempts: ExamAttempt[];
  studentName: string;
  onViewAttempt: (attempt: ExamAttempt) => void;
  onDeleteAttempt: (attempt: ExamAttempt) => void;
  onOpenMobileMenu: () => void;
  onOpenSettings: () => void;
}

export function ReportsView({
  attempts,
  studentName,
  onViewAttempt,
  onDeleteAttempt,
  onOpenMobileMenu,
  onOpenSettings,
}: ReportsViewProps) {
  const sorted = useMemo(
    () =>
      [...attempts].sort(
        (a, b) => (b.completedAt ?? b.startedAt) - (a.completedAt ?? a.startedAt)
      ),
    [attempts]
  );

  const summary = useMemo(() => {
    const totalAttempts = sorted.length;
    const totalCorrect = sorted.reduce((acc, a) => acc + a.correctCount, 0);
    const totalWrong = sorted.reduce((acc, a) => acc + a.wrongCount, 0);
    const totalTime = sorted.reduce((acc, a) => acc + a.timeTakenSec, 0);
    const avgAccuracy =
      totalCorrect + totalWrong > 0
        ? roundScore((totalCorrect / (totalCorrect + totalWrong)) * 100)
        : 0;
    return {
      totalAttempts,
      totalSolved: totalCorrect + totalWrong,
      avgAccuracy,
      totalTime,
    };
  }, [sorted]);

  const trendData = useMemo(() => {
    return [...sorted]
      .reverse()
      .slice(-12)
      .map((a, idx) => ({
        label: `#${idx + 1}`,
        title: a.notebookTitle,
        Accuracy: a.accuracyPercent,
      }));
  }, [sorted]);

  const topicRows = useMemo(() => {
    const map: Record<string, { total: number; correct: number; wrong: number }> = {};
    for (const att of sorted) {
      for (const [cat, s] of Object.entries(att.categoryStats)) {
        if (!map[cat]) map[cat] = { total: 0, correct: 0, wrong: 0 };
        map[cat].total += s.total;
        map[cat].correct += s.correct;
        map[cat].wrong += s.wrong;
      }
    }
    return Object.entries(map)
      .map(([cat, s]) => ({
        cat,
        label:
          SYLLABUS_MAP[cat as keyof typeof SYLLABUS_MAP]?.label ?? cat,
        attempted: s.correct + s.wrong,
        correct: s.correct,
        wrong: s.wrong,
        accuracy:
          s.correct + s.wrong > 0
            ? Math.round((s.correct / (s.correct + s.wrong)) * 100)
            : 0,
      }))
      .sort((a, b) => a.accuracy - b.accuracy);
  }, [sorted]);

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-white">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8 lg:px-12">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-[19px] font-bold tracking-tight text-slate-950 lg:hidden">
            PrepNotes
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-full p-2 text-slate-700 hover:bg-slate-100"
          aria-label="Settings"
        >
          <Settings className="h-[21px] w-[21px] stroke-[1.8]" />
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col px-5 pb-12 sm:px-8 lg:px-12">
        <div className="mb-6">
          <h1 className="text-[30px] font-bold tracking-tight text-slate-950">
            Reports
          </h1>
          <p className="mt-1 text-[13.5px] text-slate-500">
            Overall progress, accuracy trend, and past exam attempts
            {studentName ? ` for ${studentName}` : ''}.
          </p>
        </div>

        {sorted.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-20 text-center">
            <BarChart3 className="h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-[16px] font-semibold text-slate-900">
              No completed attempts yet
            </h2>
            <p className="mt-1 max-w-sm text-[13px] text-slate-500">
              Open any notebook from Documents and finish a Practice or Timed Exam
              session to track your progress here.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="text-[12px] font-medium text-slate-500">
                  Total Attempts
                </div>
                <div className="mt-1 text-[26px] font-bold text-slate-950">
                  {summary.totalAttempts}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="text-[12px] font-medium text-slate-500">
                  Questions Answered
                </div>
                <div className="mt-1 text-[26px] font-bold text-slate-950">
                  {summary.totalSolved}
                </div>
              </div>
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4">
                <div className="text-[12px] font-medium text-[#2f6fed]">
                  Avg. Accuracy
                </div>
                <div className="mt-1 text-[26px] font-bold text-[#2f6fed]">
                  {summary.avgAccuracy}%
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center gap-1 text-[12px] font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5" /> Study Time
                </div>
                <div className="mt-1 text-[26px] font-bold text-slate-950">
                  {formatDuration(summary.totalTime)}
                </div>
              </div>
            </div>

            {/* Accuracy Trend */}
            {trendData.length >= 2 && (
              <section className="rounded-2xl border border-slate-200 p-5 sm:p-6">
                <h2 className="text-[15.5px] font-bold text-slate-900">
                  Accuracy Trend
                </h2>
                <div className="mt-4 h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={trendData}
                      margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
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
                      <Line
                        type="monotone"
                        dataKey="Accuracy"
                        stroke="#2f6fed"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#2f6fed' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            {/* Topic Mastery Table */}
            {topicRows.length > 0 && (
              <section className="rounded-2xl border border-slate-200 p-5 sm:p-6">
                <h2 className="mb-4 text-[15.5px] font-bold text-slate-900">
                  Syllabus Head Mastery (weakest first)
                </h2>
                <div className="space-y-3">
                  {topicRows.map((row) => (
                    <div key={row.cat}>
                      <div className="mb-1 flex items-center justify-between text-[13px]">
                        <span className="font-medium text-slate-800">{row.label}</span>
                        <span className="text-slate-500">
                          <span className="font-semibold text-slate-900">
                            {row.accuracy}%
                          </span>{' '}
                          ({row.correct}✓ / {row.wrong}✗)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${
                            row.accuracy >= 75
                              ? 'bg-emerald-500'
                              : row.accuracy >= 50
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                          }`}
                          style={{ width: `${row.accuracy}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Attempt History List */}
            <section className="rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-[15.5px] font-bold text-slate-900">
                  Attempt History
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {sorted.map((att) => (
                  <div
                    key={att.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition hover:bg-slate-50/70"
                  >
                    <button
                      type="button"
                      onClick={() => onViewAttempt(att)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[14.5px] font-semibold text-slate-900">
                          {att.notebookTitle}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {att.mode === 'exam' ? 'Exam' : 'Practice'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[12px] text-slate-500">
                        {att.studentName} ·{' '}
                        {new Date(att.completedAt ?? att.startedAt).toLocaleString(
                          'en-IN',
                          { dateStyle: 'medium', timeStyle: 'short' }
                        )}{' '}
                        · {formatDuration(att.timeTakenSec)}
                      </div>
                    </button>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-[15px] font-bold text-slate-950">
                          {att.score} / {att.maxScore}
                        </div>
                        <div className="text-[11.5px] text-slate-500">
                          {att.accuracyPercent}% accuracy
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAttempt(att)}
                        className="rounded-full p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete attempt"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewAttempt(att)}
                        className="rounded-full p-1 text-slate-400 hover:text-[#2f6fed]"
                        title="Open scorecard & solutions"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
