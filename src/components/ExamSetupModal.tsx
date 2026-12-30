import { useState } from 'react';
import {
  BookOpenCheck,
  Clock,
  Play,
  RotateCcw,
  Shuffle,
  Timer,
  User,
  X,
} from 'lucide-react';
import type { ExamMode, InProgressSession, Notebook } from '../types/schema';
import { formatDuration, formatPenalty } from '../services/scoring';

interface ExamSetupModalProps {
  notebook: Notebook;
  studentName: string;
  initialMode?: ExamMode;
  savedSession?: InProgressSession | null;
  onClose: () => void;
  onResume?: (session: InProgressSession) => void;
  onStart: (config: {
    mode: ExamMode;
    shuffle: boolean;
    durationMinutes: number;
    marksPerQuestion: number;
    negativeFraction: number;
  }) => void;
}

export function ExamSetupModal({
  notebook,
  studentName,
  initialMode = 'practice',
  savedSession = null,
  onClose,
  onResume,
  onStart,
}: ExamSetupModalProps) {
  const [mode, setMode] = useState<ExamMode>(initialMode);
  const [shuffle, setShuffle] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(
    notebook.examConfig.durationMinutes
  );

  const marksPerQuestion = notebook.examConfig.marksPerQuestion;
  const negativeFraction = notebook.examConfig.negativeFraction;
  const qCount = notebook.questionCount ?? notebook.questions.length;
  const totalMarks = qCount * marksPerQuestion;

  const savedTotal = savedSession
    ? savedSession.totalQuestions ?? savedSession.questionRefs?.length ?? qCount
    : 0;
  const savedAnsweredCount = savedSession
    ? savedSession.answeredCount ??
      Object.values(savedSession.answers ?? {}).filter((a) => a?.selectedOptionId)
        .length
    : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({
      mode,
      shuffle,
      durationMinutes: Math.max(1, durationMinutes || 15),
      marksPerQuestion,
      negativeFraction,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2f6fed]">
                {qCount} MCQs
              </span>
              {savedSession && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                  In Progress
                </span>
              )}
            </div>
            <h2 className="mt-2 truncate text-[20px] font-bold text-slate-950">
              {notebook.title}
            </h2>
            {notebook.subtitle && (
              <p className="mt-0.5 text-[13px] text-slate-500">
                {notebook.subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-6 py-5">
          {/* Student Name (Read-only) */}
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[13.5px]">
            <User className="h-4 w-4 text-[#2f6fed]" />
            <span className="text-slate-500">Student:</span>
            <span className="font-semibold text-slate-900">{studentName}</span>
          </div>

          {/* Saved Progress Card */}
          {savedSession && onResume && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3">
              <div>
                <div className="text-[13.5px] font-semibold text-slate-900">
                  Continue where you left off
                </div>
                <div className="text-[12px] text-slate-600">
                  {savedSession.mode === 'exam' ? 'Exam' : 'Practice'} · Q
                  {savedSession.currentIndex + 1} of {savedTotal} ·{' '}
                  {savedAnsweredCount} answered ·{' '}
                  {formatDuration(savedSession.elapsedSec)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onResume(savedSession)}
                className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#245cd1]"
              >
                <Play className="h-3.5 w-3.5 fill-white" />
                Resume
              </button>
            </div>
          )}

          {/* Mode Selection (used for Start Fresh / New Attempt) */}
          <div>
            <div className="mb-2 text-[13px] font-semibold text-slate-800">
              {savedSession ? 'Or start from scratch' : 'Select Mode'}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('practice')}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                  mode === 'practice'
                    ? 'border-[#2f6fed] bg-blue-50/50 ring-1 ring-[#2f6fed]'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
                  <BookOpenCheck
                    className={`h-4 w-4 ${
                      mode === 'practice' ? 'text-[#2f6fed]' : 'text-slate-500'
                    }`}
                  />
                  Practice Mode
                </div>
                <p className="mt-1 text-[12px] leading-snug text-slate-500">
                  Instant solution after each question.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('exam')}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                  mode === 'exam'
                    ? 'border-[#2f6fed] bg-blue-50/50 ring-1 ring-[#2f6fed]'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center gap-2 text-[14px] font-semibold text-slate-900">
                  <Timer
                    className={`h-4 w-4 ${
                      mode === 'exam' ? 'text-[#2f6fed]' : 'text-slate-500'
                    }`}
                  />
                  Real Exam Mode
                </div>
                <p className="mt-1 text-[12px] leading-snug text-slate-500">
                  Timer, review palette & scorecard at end.
                </p>
              </button>
            </div>
          </div>

          {/* Timer & Marking */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-700">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                Duration (min)
              </label>
              <input
                type="number"
                min={1}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-28 rounded-xl border border-slate-200 px-3 py-1.5 text-[13.5px] text-slate-900 focus:border-[#2f6fed] focus:outline-none"
              />
            </div>

            <label className="mb-1.5 flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-slate-700">
              <input
                type="checkbox"
                checked={shuffle}
                onChange={(e) => setShuffle(e.target.checked)}
                className="rounded border-slate-300 text-[#2f6fed] focus:ring-[#2f6fed]"
              />
              <Shuffle className="h-3.5 w-3.5 text-slate-500" />
              Shuffle questions
            </label>
          </div>

          <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-[12.5px] text-slate-600">
            <span className="font-semibold text-slate-800">Marking:</span> +
            {marksPerQuestion} right · −{formatPenalty(marksPerQuestion, negativeFraction)}{' '}
            wrong (⅓) · Max {totalMarks}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-slate-200 px-4 py-2 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={qCount === 0}
              className={`flex items-center gap-1.5 rounded-full px-5 py-2 text-[13.5px] font-semibold transition disabled:opacity-50 ${
                savedSession
                  ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  : 'bg-[#2f6fed] text-white hover:bg-[#245cd1]'
              }`}
            >
              {savedSession ? (
                <>
                  <RotateCcw className="h-4 w-4" />
                  Start from Scratch
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-white" />
                  {mode === 'exam' ? 'Start Exam' : 'Start Practice'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
