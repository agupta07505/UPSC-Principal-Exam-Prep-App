import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Eraser,
  Flag,
  Grid3X3,
  Lightbulb,
  Pause,
  Play,
  Send,
  StickyNote,
  User,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AnswerEntry,
  InProgressSession,
  LanguageView,
  SavedQuestionRecord,
} from '../types/schema';
import { SYLLABUS_MAP } from '../data/syllabus';
import { formatDuration, formatPenalty } from '../services/scoring';

interface ExamRunnerProps {
  session: InProgressSession;
  savedMap: Record<string, SavedQuestionRecord>;
  onUpdateSession: (session: InProgressSession) => void;
  onToggleSave: (notebookId: string, questionId: string) => void;
  onUpdateNote: (notebookId: string, questionId: string, note: string) => void;
  onPracticeCheck: (
    ref: InProgressSession['questionRefs'][number],
    selectedOptionId: 'A' | 'B' | 'C' | 'D'
  ) => void;
  onSubmitExam: (session: InProgressSession) => void;
  onExitKeepProgress: (session: InProgressSession) => void;
}

export function ExamRunner({
  session,
  savedMap,
  onUpdateSession,
  onToggleSave,
  onUpdateNote,
  onPracticeCheck,
  onSubmitExam,
  onExitKeepProgress,
}: ExamRunnerProps) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [timerPaused, setTimerPaused] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [localElapsed, setLocalElapsed] = useState(session.elapsedSec);

  const isExam = session.mode === 'exam';
  const totalQuestions = session.questionRefs.length;
  const currentRef = session.questionRefs[session.currentIndex];
  const currentQ = currentRef.question;
  const currentKey = `${currentRef.notebookId}::${currentQ.id}`;
  const currentAnswer: AnswerEntry = session.answers[currentKey] ?? {
    selectedOptionId: null,
    markedForReview: false,
    visited: true,
  };
  const savedRecord = savedMap[currentKey];
  const isSaved = Boolean(savedRecord);
  const hasHindi = Boolean(currentQ.stemHi);
  const effectiveLang: LanguageView = hasHindi ? session.language : 'en';

  const durationSec = session.durationMinutes * 60;
  const remainingSec = Math.max(0, durationSec - localElapsed);
  const isLowTime = isExam && remainingSec <= 300;

  // Keep latest session/elapsed in refs for interval & auto-submit callbacks
  const sessionRef = useRef(session);
  const elapsedRef = useRef(localElapsed);
  const onUpdateRef = useRef(onUpdateSession);
  const onSubmitRef = useRef(onSubmitExam);
  useEffect(() => {
    sessionRef.current = session;
    elapsedRef.current = localElapsed;
    onUpdateRef.current = onUpdateSession;
    onSubmitRef.current = onSubmitExam;
  });

  // Timer tick
  useEffect(() => {
    if (timerPaused || confirmSubmitOpen) return;
    const id = window.setInterval(() => {
      setLocalElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerPaused, confirmSubmitOpen]);

  // Periodically persist elapsed time every 10s
  useEffect(() => {
    if (localElapsed === 0 || localElapsed % 10 !== 0) return;
    onUpdateRef.current({
      ...sessionRef.current,
      elapsedSec: localElapsed,
      updatedAt: Date.now(),
    });
  }, [localElapsed]);

  // Auto-submit if countdown reaches zero in Real Exam Mode
  useEffect(() => {
    if (isExam && remainingSec === 0 && elapsedRef.current > 0) {
      onSubmitRef.current({
        ...sessionRef.current,
        elapsedSec: elapsedRef.current,
      });
    }
  }, [isExam, remainingSec]);

  const setAnswerPatch = useCallback(
    (patch: Partial<AnswerEntry>, keyOverride?: string) => {
      const k = keyOverride ?? currentKey;
      const existing: AnswerEntry = session.answers[k] ?? {
        selectedOptionId: null,
        markedForReview: false,
        visited: true,
      };
      onUpdateSession({
        ...session,
        elapsedSec: localElapsed,
        answers: {
          ...session.answers,
          [k]: { ...existing, ...patch, visited: true },
        },
        updatedAt: Date.now(),
      });
    },
    [currentKey, localElapsed, onUpdateSession, session]
  );

  const handleSelectOption = useCallback(
    (optionId: 'A' | 'B' | 'C' | 'D') => {
      if (!isExam && currentAnswer.checkedInPractice) {
        return; // Already graded in practice mode — use "Re-attempt" to change
      }
      if (!isExam) {
        // Instant check + detailed solution in Practice Mode!
        setAnswerPatch({ selectedOptionId: optionId, checkedInPractice: true });
        onPracticeCheck(currentRef, optionId);
        return;
      }
      setAnswerPatch({ selectedOptionId: optionId });
    },
    [
      currentAnswer.checkedInPractice,
      currentRef,
      isExam,
      onPracticeCheck,
      setAnswerPatch,
    ]
  );

  const handleGoTo = useCallback(
    (index: number) => {
      const bounded = Math.max(0, Math.min(totalQuestions - 1, index));
      const targetRef = session.questionRefs[bounded];
      const targetKey = `${targetRef.notebookId}::${targetRef.question.id}`;
      const existing: AnswerEntry = session.answers[targetKey] ?? {
        selectedOptionId: null,
        markedForReview: false,
        visited: true,
      };
      onUpdateSession({
        ...session,
        currentIndex: bounded,
        elapsedSec: localElapsed,
        answers: {
          ...session.answers,
          [targetKey]: { ...existing, visited: true },
        },
        updatedAt: Date.now(),
      });
      setNoteExpanded(false);
      setPaletteOpen(false);
    },
    [localElapsed, onUpdateSession, session, totalQuestions]
  );

  // Keyboard shortcuts (ArrowLeft / ArrowRight / A-D / S to star)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') handleGoTo(session.currentIndex + 1);
      else if (e.key === 'ArrowLeft') handleGoTo(session.currentIndex - 1);
      else if (['a', 'b', 'c', 'd'].includes(e.key.toLowerCase())) {
        handleSelectOption(e.key.toUpperCase() as 'A' | 'B' | 'C' | 'D');
      } else if (e.key.toLowerCase() === 's') {
        onToggleSave(currentRef.notebookId, currentQ.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    currentQ.id,
    currentRef.notebookId,
    handleGoTo,
    handleSelectOption,
    onToggleSave,
    session.currentIndex,
  ]);

  // Stats for palette
  const stats = useMemo(() => {
    let answered = 0;
    let marked = 0;
    let notVisited = 0;
    let saved = 0;
    for (const ref of session.questionRefs) {
      const key = `${ref.notebookId}::${ref.question.id}`;
      const entry = session.answers[key];
      if (entry?.selectedOptionId) answered += 1;
      if (entry?.markedForReview) marked += 1;
      if (!entry?.visited) notVisited += 1;
      if (savedMap[key]) saved += 1;
    }
    const notAnswered = Math.max(0, totalQuestions - answered);
    return { answered, marked, notVisited, notAnswered, saved };
  }, [session.answers, session.questionRefs, savedMap, totalQuestions]);

  const showSolution = !isExam && Boolean(currentAnswer.checkedInPractice);
  const isCorrect = currentAnswer.selectedOptionId === currentQ.correctOptionId;
  const catMeta = SYLLABUS_MAP[currentQ.category];

  const paletteContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
        <div>
          <div className="text-[13.5px] font-semibold text-slate-900">
            Question Palette
          </div>
          <div className="text-[11.5px] text-slate-500">
            {stats.answered} / {totalQuestions} answered
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPaletteOpen(false)}
          className="rounded-full p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Legend */}
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 border-b border-slate-100 px-4 py-3 text-[11px] text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-emerald-500" />
          Answered ({stats.answered})
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-amber-400" />
          Review ({stats.marked})
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-slate-300 bg-white" />
          Unanswered ({stats.notAnswered})
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-blue-100 ring-1 ring-[#2f6fed]" />
          Saved ({stats.saved})
        </div>
      </div>

      {/* Number Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-5 gap-2">
          {session.questionRefs.map((ref, idx) => {
            const key = `${ref.notebookId}::${ref.question.id}`;
            const entry = session.answers[key];
            const isCurrent = idx === session.currentIndex;
            const isMarked = Boolean(entry?.markedForReview);
            const hasAns = Boolean(entry?.selectedOptionId);
            const savedItem = Boolean(savedMap[key]);

            let styleClass = 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50';
            if (!isExam && entry?.checkedInPractice) {
              styleClass =
                entry.selectedOptionId === ref.question.correctOptionId
                  ? 'border-emerald-500 bg-emerald-500 text-white'
                  : 'border-rose-500 bg-rose-500 text-white';
            } else if (isMarked && hasAns) {
              styleClass = 'border-amber-500 bg-amber-500 text-white';
            } else if (isMarked) {
              styleClass = 'border-amber-300 bg-amber-100 text-amber-900';
            } else if (hasAns) {
              styleClass = 'border-emerald-500 bg-emerald-500 text-white';
            } else if (entry?.visited) {
              styleClass = 'border-slate-300 bg-slate-100 text-slate-700';
            }

            return (
              <button
                key={key}
                type="button"
                onClick={() => handleGoTo(idx)}
                className={`relative flex h-9 items-center justify-center rounded-lg border text-[12.5px] font-semibold transition ${styleClass} ${
                  isCurrent ? 'ring-2 ring-[#2f6fed] ring-offset-1' : ''
                }`}
              >
                {idx + 1}
                {savedItem && (
                  <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-white bg-[#2f6fed]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Submit Action */}
      <div className="border-t border-slate-100 p-4">
        <button
          type="button"
          onClick={() => setConfirmSubmitOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2f6fed] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#245cd1]"
        >
          <Send className="h-4 w-4" />
          {isExam ? 'Submit Exam' : 'Finish & View Report'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9fb]">
      {/* Top Minimal Exam Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex h-16 items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() =>
                onExitKeepProgress({ ...session, elapsedSec: localElapsed })
              }
              className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              title="Save progress & return home"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[14.5px] font-bold text-slate-950 sm:text-[15.5px]">
                  {session.notebookTitle}
                </h1>
                <span
                  className={`hidden rounded-full px-2 py-0.5 text-[10.5px] font-semibold sm:inline-block ${
                    isExam
                      ? 'bg-slate-900 text-white'
                      : 'bg-blue-50 text-[#2f6fed]'
                  }`}
                >
                  {isExam ? 'EXAM MODE' : 'PRACTICE'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11.5px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <User className="h-3 w-3" />
                  {session.studentName}
                </span>
                <span className="hidden sm:inline">
                  · +{session.marksPerQuestion} / −
                  {formatPenalty(session.marksPerQuestion, session.negativeFraction)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Language switcher */}
            {hasHindi && (
              <div className="hidden rounded-full bg-slate-100 p-0.5 md:flex">
                {(['both', 'en', 'hi'] as LanguageView[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() =>
                      onUpdateSession({ ...session, language: lang })
                    }
                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition ${
                      session.language === lang
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {lang === 'both' ? 'EN+HI' : lang === 'en' ? 'EN' : 'हिं'}
                  </button>
                ))}
              </div>
            )}

            {/* Timer */}
            <div
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[13px] font-semibold ${
                isLowTime
                  ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                  : 'bg-slate-100 text-slate-800'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>
                {isExam
                  ? formatDuration(remainingSec)
                  : formatDuration(localElapsed)}
              </span>
              <button
                type="button"
                onClick={() => setTimerPaused((p) => !p)}
                className="ml-0.5 rounded-full p-0.5 hover:bg-white/80"
                title={timerPaused ? 'Resume timer' : 'Pause timer'}
              >
                {timerPaused ? (
                  <Play className="h-3 w-3" />
                ) : (
                  <Pause className="h-3 w-3" />
                )}
              </button>
            </div>

            {/* Mobile palette toggle */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-slate-700 lg:hidden"
              aria-label="Open question palette"
            >
              <Grid3X3 className="h-4 w-4" />
              <span>
                {session.currentIndex + 1}/{totalQuestions}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="hidden rounded-full bg-[#2f6fed] px-4 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#245cd1] sm:block"
            >
              {isExam ? 'Submit' : 'Finish'}
            </button>
          </div>
        </div>

        {/* Hairline Progress bar */}
        <div className="h-[2.5px] w-full bg-slate-100">
          <div
            className="h-full bg-[#2f6fed] transition-all duration-200"
            style={{
              width: `${((session.currentIndex + 1) / totalQuestions) * 100}%`,
            }}
          />
        </div>
      </header>

      {/* Main Split Workspace: Question on Left, Sticky Palette on Right */}
      <div className="flex flex-1">
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-6 sm:px-8 sm:py-8">
          <article className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-8">
            {/* Meta row */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-900 px-3 py-1 text-[12px] font-semibold text-white">
                  Q{session.currentIndex + 1} of {totalQuestions}
                </span>
                {catMeta && (
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium ${catMeta.accentBg} ${catMeta.accentText}`}
                  >
                    {catMeta.shortLabel}
                  </span>
                )}
                {currentQ.subtopic && (
                  <span className="text-[12px] text-slate-500">
                    {currentQ.subtopic}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {hasHindi && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSession({
                        ...session,
                        language:
                          session.language === 'both'
                            ? 'en'
                            : session.language === 'en'
                              ? 'hi'
                              : 'both',
                      })
                    }
                    className="rounded-full border border-slate-200 px-2.5 py-1 text-[11.5px] font-semibold text-slate-600 md:hidden"
                  >
                    {session.language === 'both'
                      ? 'EN+HI'
                      : session.language === 'en'
                        ? 'EN'
                        : 'हिं'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setAnswerPatch({
                      markedForReview: !currentAnswer.markedForReview,
                    })
                  }
                  className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                    currentAnswer.markedForReview
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Flag
                    className="h-3.5 w-3.5"
                    fill={currentAnswer.markedForReview ? '#f59e0b' : 'none'}
                  />
                  <span className="hidden sm:inline">
                    {currentAnswer.markedForReview ? 'Marked' : 'Review'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onToggleSave(currentRef.notebookId, currentQ.id)
                  }
                  className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                    isSaved
                      ? 'border-blue-200 bg-blue-50 text-[#2f6fed]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Save question for revision (shortcut: S)"
                >
                  <Bookmark
                    className="h-3.5 w-3.5"
                    fill={isSaved ? '#2f6fed' : 'none'}
                  />
                  <span className="hidden sm:inline">
                    {isSaved ? 'Saved' : 'Save'}
                  </span>
                </button>
              </div>
            </div>

            {/* Question Stem */}
            <div className="space-y-3">
              {(effectiveLang === 'en' || effectiveLang === 'both') && (
                <p className="whitespace-pre-line text-[16.5px] font-medium leading-[1.65] text-slate-950 sm:text-[17.5px]">
                  {currentQ.stem}
                </p>
              )}
              {(effectiveLang === 'hi' || effectiveLang === 'both') &&
                currentQ.stemHi && (
                  <p
                    className={`hindi-text whitespace-pre-line ${
                      effectiveLang === 'both'
                        ? 'border-l-2 border-slate-200 pl-3.5 text-[15px] text-slate-600'
                        : 'text-[16.5px] font-medium text-slate-950 sm:text-[17.5px]'
                    }`}
                  >
                    {currentQ.stemHi}
                  </p>
                )}
            </div>

            {/* Options */}
            <div className="mt-6 space-y-3">
              {currentQ.options.map((opt) => {
                const isSelected = currentAnswer.selectedOptionId === opt.id;
                const isRightOption = opt.id === currentQ.correctOptionId;

                let stateClasses =
                  'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70';
                let badgeClasses = 'bg-slate-100 text-slate-700';

                if (showSolution) {
                  if (isRightOption) {
                    stateClasses = 'border-emerald-500 bg-emerald-50/70';
                    badgeClasses = 'bg-emerald-600 text-white';
                  } else if (isSelected && !isRightOption) {
                    stateClasses = 'border-rose-400 bg-rose-50/70';
                    badgeClasses = 'bg-rose-600 text-white';
                  } else {
                    stateClasses = 'border-slate-200 bg-white opacity-70';
                  }
                } else if (isSelected) {
                  stateClasses =
                    'border-[#2f6fed] bg-blue-50/60 ring-1 ring-[#2f6fed]';
                  badgeClasses = 'bg-[#2f6fed] text-white';
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(opt.id)}
                    className={`flex w-full items-start gap-3.5 rounded-xl border p-3.5 text-left transition sm:p-4 ${stateClasses}`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold transition ${badgeClasses}`}
                    >
                      {opt.id}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {(effectiveLang === 'en' || effectiveLang === 'both') && (
                        <div className="text-[14.5px] leading-snug text-slate-900 sm:text-[15.5px]">
                          {opt.text}
                        </div>
                      )}
                      {(effectiveLang === 'hi' || effectiveLang === 'both') &&
                        opt.textHi &&
                        (effectiveLang === 'hi' || opt.textHi !== opt.text) && (
                          <div
                            className={`hindi-text ${
                              effectiveLang === 'both'
                                ? 'text-[13.5px] text-slate-500'
                                : 'text-[14.5px] text-slate-900 sm:text-[15.5px]'
                            }`}
                          >
                            {opt.textHi}
                          </div>
                        )}
                    </div>
                    {showSolution && isRightOption && (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    )}
                    {showSolution && isSelected && !isRightOption && (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Practice Mode: Instant Detailed Solution */}
            {showSolution && (
              <div
                className={`mt-7 rounded-2xl border p-5 ${
                  isCorrect
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-rose-200 bg-rose-50/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isCorrect ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600" />
                    )}
                    <span
                      className={`text-[15px] font-bold ${
                        isCorrect ? 'text-emerald-800' : 'text-rose-800'
                      }`}
                    >
                      {isCorrect
                        ? 'Correct Answer!'
                        : `Incorrect — Correct option is (${currentQ.correctOptionId})`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAnswerPatch({
                        selectedOptionId: null,
                        checkedInPractice: false,
                      })
                    }
                    className="rounded-full bg-white px-3 py-1 text-[12px] font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                  >
                    Re-attempt
                  </button>
                </div>

                <div className="mt-3.5 space-y-3 text-[14px] leading-relaxed text-slate-800">
                  {(effectiveLang === 'en' || effectiveLang === 'both') && (
                    <p className="whitespace-pre-line">{currentQ.explanation}</p>
                  )}
                  {(effectiveLang === 'hi' || effectiveLang === 'both') &&
                    currentQ.explanationHi && (
                      <p className="hindi-text whitespace-pre-line rounded-xl bg-white/70 p-3 text-[13.5px] text-slate-700 ring-1 ring-slate-200/70">
                        {currentQ.explanationHi}
                      </p>
                    )}

                  {currentQ.wrongOptionsNote && (
                    <div className="rounded-xl bg-white/80 p-3 text-[13px] text-slate-700 ring-1 ring-slate-200/70">
                      <span className="font-semibold text-slate-900">
                        Why other options are wrong:{' '}
                      </span>
                      {currentQ.wrongOptionsNote}
                    </div>
                  )}

                  {currentQ.revisionTip && (
                    <div className="flex items-start gap-2 rounded-xl bg-amber-50/90 p-3 text-[13px] text-amber-900 ring-1 ring-amber-200/70">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        <span className="font-semibold">Quick Recall: </span>
                        {currentQ.revisionTip}
                      </span>
                    </div>
                  )}

                  {currentQ.sourceCitation && (
                    <div className="text-[12px] font-medium text-slate-500">
                      Source: {currentQ.sourceCitation}
                      {currentQ.verifiedDate
                        ? ` · Verified ${currentQ.verifiedDate}`
                        : ''}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Personal Revision Note */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              {noteExpanded || savedRecord?.note ? (
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-slate-600">
                    <StickyNote className="h-3.5 w-3.5" />
                    Personal Revision Note (auto-saves this question)
                  </label>
                  <textarea
                    rows={2}
                    value={savedRecord?.note ?? ''}
                    onChange={(e) =>
                      onUpdateNote(
                        currentRef.notebookId,
                        currentQ.id,
                        e.target.value
                      )
                    }
                    placeholder="Write a memory trick or highlight for revision..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-[#2f6fed] focus:bg-white focus:outline-none"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setNoteExpanded(true)}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-slate-500 hover:text-[#2f6fed]"
                >
                  <StickyNote className="h-3.5 w-3.5" />
                  Add personal note
                </button>
              )}
            </div>
          </article>

          {/* Bottom Controls */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={session.currentIndex === 0}
                onClick={() => handleGoTo(session.currentIndex - 1)}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" /> Previous
              </button>
              {currentAnswer.selectedOptionId && isExam && (
                <button
                  type="button"
                  onClick={() => setAnswerPatch({ selectedOptionId: null })}
                  className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  <Eraser className="h-3.5 w-3.5" /> Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {session.currentIndex < totalQuestions - 1 ? (
                <button
                  type="button"
                  onClick={() => handleGoTo(session.currentIndex + 1)}
                  className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-5 py-2 text-[13.5px] font-semibold text-white transition hover:bg-[#245cd1]"
                >
                  {isExam ? 'Save & Next' : 'Next'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2 text-[13.5px] font-semibold text-white transition hover:bg-emerald-700"
                >
                  <Send className="h-4 w-4" />
                  {isExam ? 'Submit Exam' : 'Finish & Report'}
                </button>
              )}
            </div>
          </div>
          <div className="mt-3 hidden text-center text-[11px] text-slate-400 sm:block">
            Shortcuts: A / B / C / D to answer · ← / → navigate · S to save question
          </div>
        </main>

        {/* Desktop Sticky Palette */}
        <aside className="hidden h-[calc(100vh-4rem)] w-[272px] shrink-0 border-l border-slate-200 bg-white lg:sticky lg:top-16 lg:block">
          {paletteContent}
        </aside>
      </div>

      {/* Mobile Palette Drawer */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setPaletteOpen(false)}
          />
          <div className="relative z-10 h-full w-[290px] max-w-[85vw] shadow-2xl">
            {paletteContent}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-[18px] font-bold text-slate-950">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              {isExam ? 'Submit your exam?' : 'Finish this session?'}
            </div>
            <p className="mt-2 text-[13.5px] text-slate-600">
              Your detailed scorecard and solution review will open immediately. Any
              wrong answers will also be added to your consolidated{' '}
              <span className="font-semibold text-slate-800">Mistakes</span> report.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-[12px]">
              <div>
                <div className="text-[18px] font-bold text-emerald-600">
                  {stats.answered}
                </div>
                <div className="text-slate-500">Answered</div>
              </div>
              <div>
                <div className="text-[18px] font-bold text-slate-700">
                  {stats.notAnswered}
                </div>
                <div className="text-slate-500">Skipped</div>
              </div>
              <div>
                <div className="text-[18px] font-bold text-amber-600">
                  {stats.marked}
                </div>
                <div className="text-slate-500">Review</div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="rounded-full border border-slate-200 px-4 py-2 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Keep Solving
              </button>
              <button
                type="button"
                onClick={() =>
                  onSubmitExam({ ...session, elapsedSec: localElapsed })
                }
                className="rounded-full bg-[#2f6fed] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-[#245cd1]"
              >
                Yes, Show Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
