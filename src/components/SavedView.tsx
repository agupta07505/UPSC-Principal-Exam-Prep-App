import { useMemo, useState } from 'react';
import {
  Bookmark,
  Eye,
  EyeOff,
  Lightbulb,
  Menu,
  Play,
  Printer,
  Search,
  Settings,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type { Notebook, SavedQuestionRecord } from '../types/schema';
import { SYLLABUS_MAP } from '../data/syllabus';
import type { QuestionRef } from '../services/scoring';

interface SavedViewProps {
  notebooks: Notebook[];
  savedRecords: SavedQuestionRecord[];
  onToggleSave: (notebookId: string, questionId: string) => void;
  onUpdateNote: (notebookId: string, questionId: string, note: string) => void;
  onPracticeRefs: (title: string, refs: QuestionRef[]) => void;
  onOpenMobileMenu: () => void;
  onOpenSettings: () => void;
}

export function SavedView({
  notebooks,
  savedRecords,
  onToggleSave,
  onUpdateNote,
  onPracticeRefs,
  onOpenMobileMenu,
  onOpenSettings,
}: SavedViewProps) {
  const [search, setSearch] = useState('');
  const [notebookFilter, setNotebookFilter] = useState('all');
  const [revealAll, setRevealAll] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});

  const enriched = useMemo(() => {
    const nbMap = new Map(notebooks.map((n) => [n.id, n]));
    return savedRecords
      .map((rec) => {
        const nb = nbMap.get(rec.notebookId);
        const q = nb?.questions.find((item) => item.id === rec.questionId);
        if (!nb || !q) return null;
        return { rec, notebook: nb, question: q };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => b.rec.savedAt - a.rec.savedAt);
  }, [notebooks, savedRecords]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((item) => {
      if (notebookFilter !== 'all' && item.notebook.id !== notebookFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.question.stem.toLowerCase().includes(q) ||
        (item.question.subtopic ?? '').toLowerCase().includes(q) ||
        item.rec.note.toLowerCase().includes(q) ||
        item.notebook.title.toLowerCase().includes(q)
      );
    });
  }, [enriched, notebookFilter, search]);

  const handleStartPractice = () => {
    const refs: QuestionRef[] = filtered.map((item) => ({
      notebookId: item.notebook.id,
      notebookTitle: item.notebook.title,
      question: item.question,
    }));
    onPracticeRefs('Saved Questions Revision', refs);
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
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[30px] font-bold tracking-tight text-slate-950">
              Saved
            </h1>
            <p className="mt-1 text-[13.5px] text-slate-500">
              Bookmarked questions and personal revision notes across all notebooks.
            </p>
          </div>
          {filtered.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => setRevealAll((r) => !r)}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
              >
                {revealAll ? (
                  <>
                    <EyeOff className="h-4 w-4" /> Hide Answers
                  </>
                ) : (
                  <>
                    <Eye className="h-4 w-4" /> Show All Answers
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-4 w-4" /> Print
              </button>
              <button
                type="button"
                onClick={handleStartPractice}
                className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#245cd1]"
              >
                <Play className="h-3.5 w-3.5 fill-white" /> Practice ({filtered.length})
              </button>
            </div>
          )}
        </div>

        {/* Filters */}
        {enriched.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-3 no-print">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search saved questions or notes..."
                className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pr-4 pl-10 text-[13.5px] focus:border-[#2f6fed] focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={notebookFilter}
              onChange={(e) => setNotebookFilter(e.target.value)}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-[13px] font-medium text-slate-700 focus:border-[#2f6fed] focus:outline-none"
            >
              <option value="all">All Notebooks ({enriched.length})</option>
              {notebooks.map((nb) => {
                const count = enriched.filter((e) => e.notebook.id === nb.id).length;
                if (count === 0) return null;
                return (
                  <option key={nb.id} value={nb.id}>
                    {nb.title} ({count})
                  </option>
                );
              })}
            </select>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-20 text-center">
            <Bookmark className="h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-[16px] font-semibold text-slate-900">
              No saved questions yet
            </h2>
            <p className="mt-1 max-w-sm text-[13px] text-slate-500">
              While practicing or reviewing any paper, click the Save icon (or press
              <span className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
                S
              </span>
              ) to keep tricky questions here for quick last-day revision.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map(({ rec, notebook, question }) => {
              const shown = revealAll || Boolean(revealedKeys[rec.key]);
              const cat = SYLLABUS_MAP[question.category];
              return (
                <article
                  key={rec.key}
                  className="print-break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11.5px] font-semibold text-slate-700">
                        {notebook.title}
                      </span>
                      {cat && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${cat.accentBg} ${cat.accentText}`}
                        >
                          {cat.shortLabel}
                        </span>
                      )}
                      {question.subtopic && (
                        <span className="text-[12px] text-slate-500">
                          {question.subtopic}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 no-print">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedKeys((prev) => ({
                            ...prev,
                            [rec.key]: !prev[rec.key],
                          }))
                        }
                        className="flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-[12px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {shown ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" /> Hide
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" /> Answer
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSave(notebook.id, question.id)}
                        className="rounded-full p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove from saved"
                      >
                        <Trash2 className="h-4 w-4" />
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
                      const isRight = shown && opt.id === question.correctOptionId;
                      return (
                        <div
                          key={opt.id}
                          className={`rounded-xl border px-3 py-2 text-[13px] ${
                            isRight
                              ? 'border-emerald-400 bg-emerald-50/70 font-medium text-emerald-950'
                              : 'border-slate-100 bg-slate-50/60 text-slate-700'
                          }`}
                        >
                          <span className="mr-1.5 font-bold">({opt.id})</span>
                          {opt.text}
                        </div>
                      );
                    })}
                  </div>

                  {shown && (
                    <div className="mt-4 space-y-2 rounded-xl bg-emerald-50/40 p-4 text-[13.5px] text-slate-800 ring-1 ring-emerald-200/70">
                      <div className="font-semibold text-emerald-800">
                        Correct Answer: ({question.correctOptionId})
                      </div>
                      <p className="whitespace-pre-line">{question.explanation}</p>
                      {question.revisionTip && (
                        <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
                          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>{question.revisionTip}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-4 border-t border-slate-100 pt-3 no-print">
                    <label className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-500">
                      <StickyNote className="h-3.5 w-3.5" /> Personal Note
                    </label>
                    <input
                      type="text"
                      value={rec.note}
                      onChange={(e) =>
                        onUpdateNote(notebook.id, question.id, e.target.value)
                      }
                      placeholder="Add a reminder or memory trick..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-[13px] focus:border-[#2f6fed] focus:bg-white focus:outline-none"
                    />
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
