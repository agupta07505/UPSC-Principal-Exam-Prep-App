import { useState } from 'react';
import {
  BookOpenCheck,
  Clock,
  Languages,
  Play,
  Shuffle,
  Timer,
  User,
  X,
} from 'lucide-react';
import type { ExamMode, LanguageView, Notebook } from '../types/schema';
import { formatPenalty } from '../services/scoring';

interface ExamSetupModalProps {
  notebook: Notebook;
  initialStudentName: string;
  initialMode?: ExamMode;
  initialLanguage: LanguageView;
  onClose: () => void;
  onStart: (config: {
    studentName: string;
    mode: ExamMode;
    language: LanguageView;
    shuffle: boolean;
    durationMinutes: number;
    marksPerQuestion: number;
    negativeFraction: number;
  }) => void;
}

export function ExamSetupModal({
  notebook,
  initialStudentName,
  initialMode = 'practice',
  initialLanguage,
  onClose,
  onStart,
}: ExamSetupModalProps) {
  const [studentName, setStudentName] = useState(initialStudentName);
  const [mode, setMode] = useState<ExamMode>(initialMode);
  const [language, setLanguage] = useState<LanguageView>(initialLanguage);
  const [shuffle, setShuffle] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(
    notebook.examConfig.durationMinutes
  );
  const [nameError, setNameError] = useState('');

  const marksPerQuestion = notebook.examConfig.marksPerQuestion;
  const negativeFraction = notebook.examConfig.negativeFraction;
  const hasHindi = notebook.questions.some((q) => Boolean(q.stemHi));
  const totalMarks = notebook.questions.length * marksPerQuestion;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = studentName.trim();
    if (!cleaned) {
      setNameError('Please enter student name before starting.');
      return;
    }
    onStart({
      studentName: cleaned,
      mode,
      language: hasHindi ? language : 'en',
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
                {notebook.questions.length} MCQs
              </span>
              {notebook.isSample && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  Sample Template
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
          {/* Student Name */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
              <User className="h-4 w-4 text-slate-500" />
              Student Name
            </label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => {
                setStudentName(e.target.value);
                if (nameError) setNameError('');
              }}
              placeholder="Enter student name (e.g., Rajesh Gupta)"
              autoFocus={!initialStudentName}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[14.5px] text-slate-900 placeholder:text-slate-400 focus:border-[#2f6fed] focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
            {nameError && (
              <p className="mt-1 text-[12px] text-rose-600">{nameError}</p>
            )}
          </div>

          {/* Mode Selection */}
          <div>
            <div className="mb-2 text-[13px] font-semibold text-slate-800">
              Select Mode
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
                  Solve and see detailed solution, rule citation & notes after each question.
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
                  Countdown timer, question palette, mark for review, scorecard at end.
                </p>
              </button>
            </div>
          </div>

          {/* Language + Timer row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-700">
                <Languages className="h-3.5 w-3.5 text-slate-500" />
                Medium
              </label>
              <div className="flex rounded-xl bg-slate-100 p-1">
                {(['both', 'en', 'hi'] as LanguageView[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    disabled={!hasHindi && lang !== 'en'}
                    onClick={() => setLanguage(lang)}
                    className={`flex-1 rounded-lg py-1.5 text-[12px] font-medium transition ${
                      language === lang
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 disabled:opacity-40'
                    }`}
                  >
                    {lang === 'both' ? 'EN + HI' : lang === 'en' ? 'English' : 'हिंदी'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-700">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                Duration (minutes)
              </label>
              <input
                type="number"
                min={1}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-[13.5px] text-slate-900 focus:border-[#2f6fed] focus:outline-none"
              />
            </div>
          </div>

          {/* Marking Scheme Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 text-[12.5px] text-slate-600">
            <div>
              <span className="font-semibold text-slate-800">Marking:</span>{' '}
              +{marksPerQuestion} right · −{formatPenalty(marksPerQuestion, negativeFraction)}{' '}
              wrong (⅓) · Max {totalMarks}
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={shuffle}
                onChange={(e) => setShuffle(e.target.checked)}
                className="rounded border-slate-300 text-[#2f6fed] focus:ring-[#2f6fed]"
              />
              <Shuffle className="h-3.5 w-3.5 text-slate-500" />
              Shuffle
            </label>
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
              disabled={notebook.questions.length === 0}
              className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-5 py-2 text-[13.5px] font-semibold text-white transition hover:bg-[#245cd1] disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-white" />
              {mode === 'exam' ? 'Start Exam' : 'Start Practice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
