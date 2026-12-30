import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FolderInput,
  Pencil,
  Play,
  Star,
  Timer,
  Trash2,
} from 'lucide-react';
import type { CoverStyle, Folder, Notebook } from '../types/schema';

interface NotebookCardProps {
  notebook: Notebook;
  folders: Folder[];
  bestScoreLabel?: string;
  resumeLabel?: string;
  onOpen: (notebook: Notebook, preferredMode?: 'practice' | 'exam') => void;
  onToggleStar: (notebook: Notebook) => void;
  onRename: (notebook: Notebook) => void;
  onMove: (notebook: Notebook, folderId: string | null) => void;
  onExport: (notebook: Notebook) => void;
  onDelete: (notebook: Notebook) => void;
}

function CoverGraphic({
  title,
  count,
  style,
  isSample,
}: {
  title: string;
  count: number;
  style: CoverStyle;
  isSample: boolean;
}) {
  if (style === 'minimal-blue') {
    return (
      <div className="flex h-full w-full flex-col justify-between bg-white p-3">
        <div className="pr-5">
          <div className="h-1 w-8 rounded-full bg-[#2f6fed]" />
          <div className="mt-3 line-clamp-3 text-[9.5px] font-semibold leading-snug text-slate-800">
            {title}
          </div>
          <div className="mt-2 space-y-1.5">
            <div className="h-[1px] w-full bg-slate-200" />
            <div className="h-[1px] w-4/5 bg-slate-200" />
            <div className="h-[1px] w-full bg-slate-100" />
            <div className="h-[1px] w-2/3 bg-slate-100" />
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-2">
          <span className="text-[8.5px] font-semibold uppercase tracking-wide text-[#2f6fed]">
            {count} MCQs
          </span>
          {isSample && (
            <span className="rounded bg-blue-50 px-1 py-0.5 text-[7.5px] font-semibold text-blue-600">
              SAMPLE
            </span>
          )}
        </div>
      </div>
    );
  }

  if (style === 'academic-cream') {
    return (
      <div className="flex h-full w-full flex-col justify-between bg-[#faf8f2] p-3">
        <div className="flex h-full flex-col justify-between rounded border border-amber-200/70 p-2">
          <div className="pt-1 pr-4">
            <div className="text-[6.5px] font-semibold uppercase tracking-[0.14em] text-amber-800/70">
              UPSC Principal
            </div>
            <div className="mt-1.5 line-clamp-3 text-[9.5px] font-semibold leading-snug text-slate-800">
              {title}
            </div>
          </div>
          <div className="space-y-1 border-t border-amber-200/70 pt-1.5">
            <div className="flex items-center justify-between text-[8.5px] font-semibold text-amber-900/80">
              <span>{count} Qs</span>
              {isSample && <span>SAMPLE</span>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (style === 'emerald-grid') {
    return (
      <div
        className="flex h-full w-full flex-col justify-between bg-white p-3"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(16,185,129,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.08) 1px, transparent 1px)',
          backgroundSize: '12px 12px',
        }}
      >
        <div className="pt-5">
          <span className="inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[8px] font-semibold text-emerald-700">
            {count} MCQs
          </span>
          <div className="mt-2 line-clamp-3 text-[9.5px] font-semibold leading-snug text-slate-800">
            {title}
          </div>
        </div>
        <div className="h-1 w-10 rounded-full bg-emerald-500/70" />
      </div>
    );
  }

  if (style === 'ruled-navy') {
    return (
      <div className="flex h-full w-full flex-col justify-between bg-white p-3">
        <div className="border-l-2 border-slate-300 pt-5 pl-2">
          <div className="line-clamp-3 text-[9.5px] font-semibold leading-snug text-slate-900">
            {title}
          </div>
          <div className="mt-3 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[1px] w-full bg-slate-200/80" />
            ))}
          </div>
        </div>
        <div className="text-[8.5px] font-semibold text-slate-500">
          {count} Questions
        </div>
      </div>
    );
  }

  // Default: 'geometric-white' & 'slate-lines' — inspired by "COA Practical Cheat Sheet" in reference image!
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-white p-3">
      <div className="relative z-10 pt-5 pr-1">
        <div className="line-clamp-3 text-[9.5px] font-bold leading-snug text-slate-900">
          {title}
        </div>
        <div className="mt-1 text-[8px] font-medium text-slate-400">
          {count} Verified MCQs
        </div>
      </div>

      {/* Minimal angled architectural lines matching the Goodnotes reference thumbnail */}
      <svg
        viewBox="0 0 120 80"
        className="absolute right-0 bottom-0 left-0 h-[56%] w-full opacity-55"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {[0, 8, 16, 24, 32, 40, 48].map((offset) => (
          <polyline
            key={offset}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="0.7"
            points={`0,${80 - offset} ${48 + offset * 0.45},${34 + offset * 0.15} 120,${80 - offset * 0.6}`}
          />
        ))}
      </svg>

      {isSample && (
        <div className="relative z-10 flex items-center justify-end">
          <span className="rounded bg-white/90 px-1.5 py-0.5 text-[7.5px] font-semibold text-slate-500 ring-1 ring-slate-200">
            SAMPLE
          </span>
        </div>
      )}
    </div>
  );
}

export function NotebookCard({
  notebook,
  folders,
  bestScoreLabel,
  resumeLabel,
  onOpen,
  onToggleStar,
  onRename,
  onMove,
  onExport,
  onDelete,
}: NotebookCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setMoveOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const dateLabel = new Date(notebook.updatedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="group relative flex flex-col items-center">
      {/* Portrait paper notebook cover */}
      <button
        type="button"
        onClick={() => onOpen(notebook)}
        className="relative aspect-[3/3.85] w-full max-w-[138px] overflow-hidden rounded-lg border border-slate-200/90 bg-white text-left shadow-[0_2px_8px_rgba(15,23,42,0.05)] transition-all duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_6px_16px_rgba(15,23,42,0.08)] focus:outline-none"
      >
        <CoverGraphic
          title={notebook.title}
          count={notebook.questionCount ?? notebook.questions.length}
          style={notebook.coverStyle}
          isSample={notebook.isSample}
        />

        {/* Star icon — top-right corner just like Goodnotes */}
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            onToggleStar(notebook);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onToggleStar(notebook);
            }
          }}
          title={notebook.starred ? 'Remove from starred' : 'Star notebook'}
          className={`absolute top-2 right-2 z-20 flex h-6 w-6 items-center justify-center rounded-full transition ${
            notebook.starred
              ? 'bg-white/95 text-amber-500 shadow-xs ring-1 ring-amber-200/70'
              : 'bg-white/80 text-slate-400 hover:text-amber-500'
          }`}
        >
          <Star
            className="h-3.5 w-3.5"
            fill={notebook.starred ? '#f59e0b' : 'none'}
            strokeWidth={2}
          />
        </span>
      </button>

      {/* Title + dropdown chevron */}
      <div
        className="relative mt-2.5 flex w-full max-w-[144px] items-start justify-center gap-0.5"
        ref={menuRef}
      >
        <button
          type="button"
          onClick={() => onOpen(notebook)}
          className="line-clamp-2 text-center text-[13px] font-medium leading-tight text-slate-900 hover:text-[#2f6fed]"
        >
          {notebook.title}
        </button>
        <button
          type="button"
          onClick={() => {
            setMenuOpen((prev) => !prev);
            setMoveOpen(false);
          }}
          className="mt-0.5 shrink-0 rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          aria-label={`Options for ${notebook.title}`}
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        {menuOpen && (
          <div className="absolute top-full left-1/2 z-30 mt-1.5 w-48 -translate-x-1/2 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpen(notebook, 'practice');
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-slate-800 hover:bg-slate-50"
            >
              <Play className="h-4 w-4 text-[#2f6fed]" /> Practice Mode
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpen(notebook, 'exam');
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-slate-800 hover:bg-slate-50"
            >
              <Timer className="h-4 w-4 text-slate-600" /> Timed Exam Mode
            </button>
            <div className="my-1 border-t border-slate-100" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onRename(notebook);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-4 w-4 text-slate-500" /> Rename
            </button>
            <button
              type="button"
              onClick={() => setMoveOpen((prev) => !prev)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
            >
              <span className="flex items-center gap-2.5">
                <FolderInput className="h-4 w-4 text-slate-500" /> Move to folder
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition ${
                  moveOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {moveOpen && (
              <div className="border-y border-slate-100 bg-slate-50/70 py-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setMoveOpen(false);
                    onMove(notebook, null);
                  }}
                  className={`w-full px-6 py-1.5 text-left text-[12px] hover:bg-slate-100 ${
                    notebook.folderId === null
                      ? 'font-semibold text-[#2f6fed]'
                      : 'text-slate-600'
                  }`}
                >
                  Home (Root)
                </button>
                {folders.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setMoveOpen(false);
                      onMove(notebook, f.id);
                    }}
                    className={`w-full truncate px-6 py-1.5 text-left text-[12px] hover:bg-slate-100 ${
                      notebook.folderId === f.id
                        ? 'font-semibold text-[#2f6fed]'
                        : 'text-slate-600'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onExport(notebook);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-slate-500" /> Export JSON
            </button>
            <div className="my-1 border-t border-slate-100" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete(notebook);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          </div>
        )}
      </div>

      {/* Subtle metadata timestamp */}
      <div className="mt-1 text-center text-[11px] text-slate-400">
        {resumeLabel ? (
          <span className="font-semibold text-[#2f6fed]">{resumeLabel} · </span>
        ) : bestScoreLabel ? (
          <span className="font-medium text-emerald-600">{bestScoreLabel} · </span>
        ) : null}
        {notebook.questionCount ?? notebook.questions.length} Qs · {dateLabel}
      </div>
    </div>
  );
}
