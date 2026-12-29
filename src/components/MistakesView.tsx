import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Copy,
  Lightbulb,
  Menu,
  Play,
  Printer,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import type {
  MistakeRecord,
  Notebook,
  SavedQuestionRecord,
  SyllabusCategory,
} from '../types/schema';
import { SYLLABUS_HEADS, SYLLABUS_MAP } from '../data/syllabus';
import type { QuestionRef } from '../services/scoring';

interface MistakesViewProps {
  notebooks: Notebook[];
  mistakes: MistakeRecord[];
  savedMap: Record<string, SavedQuestionRecord>;
  studentName: string;
  onToggleSave: (notebookId: string, questionId: string) => void;
  onToggleMastered: (mistake: MistakeRecord) => void;
  onRemoveMistake: (mistake: MistakeRecord) => void;
  onPracticeRefs: (title: string, refs: QuestionRef[]) => void;
  onCopyForReviseDeep: (text: string) => void;
  onOpenMobileMenu: () => void;
  onOpenSettings: () => void;
}

export function MistakesView({
  notebooks,
  mistakes,
  savedMap,
  studentName,
  onToggleSave,
  onToggleMastered,
  onRemoveMistake,
  onPracticeRefs,
  onCopyForReviseDeep,
  onOpenMobileMenu,
  onOpenSettings,
}: MistakesViewProps) {
  const [statusFilter, setStatusFilter] = useState<'unmastered' | 'all' | 'mastered'>(
    'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<SyllabusCategory | 'all'>('all');
  const [notebookFilter, setNotebookFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const enriched = useMemo(() => {
    const nbMap = new Map(notebooks.map((n) => [n.id, n]));
    return mistakes
      .map((m) => {
        const nb = nbMap.get(m.notebookId);
        const q = nb?.questions.find((item) => item.id === m.questionId);
        if (!nb || !q) return null;
        return { mistake: m, notebook: nb, question: q };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort(
        (a, b) =>
          Number(a.mistake.mastered) - Number(b.mistake.mastered) ||
          b.mistake.wrongCount - a.mistake.wrongCount ||
          b.mistake.lastAttemptAt - a.mistake.lastAttemptAt
      );
  }, [mistakes, notebooks]);

  const unmasteredCount = enriched.filter((e) => !e.mistake.mastered).length;
  const masteredCount = enriched.filter((e) => e.mistake.mastered).length;

  const weakestCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of enriched) {
      if (!e.mistake.mastered) {
        counts[e.mistake.category] = (counts[e.mistake.category] ?? 0) + e.mistake.wrongCount;
      }
    }
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (!top) return null;
    return SYLLABUS_MAP[top[0] as SyllabusCategory]?.shortLabel ?? top[0];
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((e) => {
      if (statusFilter === 'unmastered' && e.mistake.mastered) return false;
      if (statusFilter === 'mastered' && !e.mistake.mastered) return false;
      if (categoryFilter !== 'all' && e.mistake.category !== categoryFilter) return false;
      if (notebookFilter !== 'all' && e.notebook.id !== notebookFilter) return false;
      if (!q) return true;
      return (
        e.question.stem.toLowerCase().includes(q) ||
        (e.question.subtopic ?? '').toLowerCase().includes(q) ||
        e.notebook.title.toLowerCase().includes(q)
      );
    });
  }, [enriched, statusFilter, categoryFilter, notebookFilter, search]);

  const handlePracticeMistakes = () => {
    const targets = filtered.length > 0 ? filtered : enriched;
    const refs: QuestionRef[] = targets.map((item) => ({
      notebookId: item.notebook.id,
      notebookTitle: item.notebook.title,
      question: item.question,
    }));
    onPracticeRefs('Wrong Answers Revision Drill', refs);
  };

  const handleExportForRevise = () => {
    const targets = filtered.length > 0 ? filtered : enriched;
    const text = targets
      .map(
        (e, i) =>
          `${i + 1}. [${e.notebook.title} — ${e.question.subtopic ?? e.question.category}] (Wrong ${e.mistake.wrongCount}x)\nQ: ${e.question.stem}\nCorrect: ${e.question.correctOptionId} — ${e.question.options.find((o) => o.id === e.question.correctOptionId)?.text ?? ''}\nLast wrong choice: ${e.mistake.lastSelectedOptionId}`
      )
      .join('\n\n');
    onCopyForReviseDeep(text);
  };

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-white">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8 lg:px-12 no-print">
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

      <main className="print-container mx-auto flex w-full max-w-[1160px] flex-1 flex-col px-5 pb-12 sm:px-8 lg:px-12">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[30px] font-bold tracking-tight text-slate-950">
              Mistakes Report
            </h1>
            <p className="mt-1 text-[13.5px] text-slate-500">
              Every wrong answer across all papers in one place
              {studentName ? ` for ${studentName}` : ''}. Answering a mistake right
              automatically marks it mastered.
            </p>
          </div>
          {enriched.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleExportForRevise}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                title="Copy wrong questions list to paste with /revise-deep"
              >
                <Copy className="h-4 w-4" /> Copy for /revise-deep
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-4 w-4" /> Print Sheet
              </button>
              <button
                type="button"
                onClick={handlePracticeMistakes}
                className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#245cd1]"
              >
                <Play className="h-3.5 w-3.5 fill-white" /> Practice Mistakes ({filtered.length})
              </button>
            </div>
          )}
        </div>

        {/* Summary KPI Cards */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-[12px] font-medium text-slate-500">Total Logged</div>
            <div className="mt-1 text-[26px] font-bold text-slate-950">
              {enriched.length}
            </div>
          </div>
          <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 p-4">
            <div className="text-[12px] font-medium text-rose-700">Needs Revision</div>
            <div className="mt-1 text-[26px] font-bold text-rose-700">
              {unmasteredCount}
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4">
            <div className="text-[12px] font-medium text-emerald-700">Mastered</div>
            <div className="mt-1 text-[26px] font-bold text-emerald-700">
              {masteredCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-[12px] font-medium text-slate-500">Weakest Area</div>
            <div className="mt-1 truncate text-[17px] font-bold text-slate-950">
              {weakestCategory ?? '—'}
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        {enriched.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-2.5 no-print">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search wrong questions..."
                className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pr-4 pl-10 text-[13.5px] focus:border-[#2f6fed] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex rounded-full bg-slate-100 p-1">
              {(['all', 'unmastered', 'mastered'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`rounded-full px-3 py-1 text-[12px] font-semibold capitalize transition ${
                    statusFilter === s
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {s === 'unmastered' ? 'Active' : s}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as SyllabusCategory | 'all')
              }
              className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[12.5px] font-medium text-slate-700 focus:border-[#2f6fed] focus:outline-none"
            >
              <option value="all">All Topics</option>
              {SYLLABUS_HEADS.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.shortLabel}
                </option>
              ))}
            </select>

            <select
              value={notebookFilter}
              onChange={(e) => setNotebookFilter(e.target.value)}
              className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[12.5px] font-medium text-slate-700 focus:border-[#2f6fed] focus:outline-none"
            >
              <option value="all">All Papers</option>
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-20 text-center">
            <AlertCircle className="h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-[16px] font-semibold text-slate-900">
              {enriched.length === 0
                ? 'Zero mistakes logged yet'
                : 'No mistakes match these filters'}
            </h2>
            <p className="mt-1 max-w-sm text-[13px] text-slate-500">
              {enriched.length === 0
                ? 'Whenever you answer a question incorrectly in Practice or Real Exam mode, it will appear right here automatically across all notebooks.'
                : 'Try switching status or topic filters above.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map(({ mistake, notebook, question }) => {
              const cat = SYLLABUS_MAP[mistake.category];
              const isSaved = Boolean(savedMap[mistake.key]);
              return (
                <article
                  key={mistake.key}
                  className={`print-break-inside-avoid rounded-2xl border bg-white p-5 shadow-xs sm:p-6 ${
                    mistake.mastered
                      ? 'border-emerald-200/80'
                      : 'border-rose-200/80'
                  }`}
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                          mistake.mastered
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {mistake.mastered
                          ? 'Mastered'
                          : `Wrong ${mistake.wrongCount}×`}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11.5px] font-medium text-slate-700">
                        {notebook.title}
                      </span>
                      {cat && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${cat.accentBg} ${cat.accentText}`}
                        >
                          {cat.shortLabel}
                        </span>
                      )}
                      <span className="text-[11.5px] text-slate-400">
                        Last wrong choice: ({mistake.lastSelectedOptionId}) → Right:{' '}
                        ({mistake.correctOptionId})
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 no-print">
                      <button
                        type="button"
                        onClick={() => onToggleMastered(mistake)}
                        className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-medium transition ${
                          mistake.mastered
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {mistake.mastered ? 'Mastered' : 'Mark Mastered'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSave(notebook.id, question.id)}
                        className={`rounded-full border p-1.5 ${
                          isSaved
                            ? 'border-blue-200 bg-blue-50 text-[#2f6fed]'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                        title="Save question"
                      >
                        <Bookmark
                          className="h-3.5 w-3.5"
                          fill={isSaved ? '#2f6fed' : 'none'}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveMistake(mistake)}
                        className="rounded-full p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove from mistakes report"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="whitespace-pre-line text-[15px] font-medium leading-relaxed text-slate-950">
                    {question.stem}
                  </p>
                  {question.stemHi && (
                    <p className="hindi-text mt-1.5 whitespace-pre-line text-[13.5px] text-slate-500">
                      {question.stemHi}
                    </p>
                  )}

                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {question.options.map((opt) => {
                      const isRight = opt.id === question.correctOptionId;
                      const isWrongChoice =
                        opt.id === mistake.lastSelectedOptionId && !isRight;
                      return (
                        <div
                          key={opt.id}
                          className={`rounded-xl border px-3 py-2 text-[13px] ${
                            isRight
                              ? 'border-emerald-400 bg-emerald-50/70 font-medium text-emerald-950'
                              : isWrongChoice
                                ? 'border-rose-300 bg-rose-50/60 text-rose-900'
                                : 'border-slate-100 bg-slate-50/60 text-slate-700'
                          }`}
                        >
                          <span className="mr-1.5 font-bold">({opt.id})</span>
                          {opt.text}
                          {isWrongChoice && (
                            <span className="ml-1.5 text-[11px] font-semibold text-rose-700">
                              (your choice)
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-[13.5px] leading-relaxed text-slate-800">
                    <p className="whitespace-pre-line">{question.explanation}</p>
                    {question.wrongOptionsNote && (
                      <p className="text-[12.5px] text-slate-600">
                        <span className="font-semibold text-slate-900">
                          Avoid this trap:{' '}
                        </span>
                        {question.wrongOptionsNote}
                      </p>
                    )}
                    {question.revisionTip && (
                      <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
                        <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span>{question.revisionTip}</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
