import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FolderPlus,
  Menu,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  ExamAttempt,
  Folder,
  InProgressSession,
  Notebook,
} from '../types/schema';
import { OFFICIAL_EXAM_INFO } from '../data/syllabus';
import { FolderCard } from './FolderCard';
import { NotebookCard } from './NotebookCard';

type SortOption = 'date' | 'name' | 'questions';

interface HomeDocumentsProps {
  folders: Folder[];
  notebooks: Notebook[];
  attempts: ExamAttempt[];
  currentFolderId: string | null;
  studentName: string;
  daysLeft: number;
  inProgress: InProgressSession | null;
  onChangeFolder: (folderId: string | null) => void;
  onOpenNotebook: (notebook: Notebook, preferredMode?: 'practice' | 'exam') => void;
  onToggleStarFolder: (folder: Folder) => void;
  onToggleStarNotebook: (notebook: Notebook) => void;
  onRenameFolder: (folder: Folder) => void;
  onRenameNotebook: (notebook: Notebook) => void;
  onMoveNotebook: (notebook: Notebook, folderId: string | null) => void;
  onExportNotebook: (notebook: Notebook) => void;
  onDeleteFolder: (folder: Folder) => void;
  onDeleteNotebook: (notebook: Notebook) => void;
  onNewFolder: () => void;
  onNewNotebook: () => void;
  onOpenGenerate: () => void;
  onImportJsonFile: (file: File) => void;
  onOpenSettings: () => void;
  onResumeSession: (session: InProgressSession) => void;
  onDiscardSession: (session: InProgressSession) => void;
  onOpenMobileMenu: () => void;
}

export function HomeDocuments({
  folders,
  notebooks,
  attempts,
  currentFolderId,
  studentName,
  daysLeft,
  inProgress,
  onChangeFolder,
  onOpenNotebook,
  onToggleStarFolder,
  onToggleStarNotebook,
  onRenameFolder,
  onRenameNotebook,
  onMoveNotebook,
  onExportNotebook,
  onDeleteFolder,
  onDeleteNotebook,
  onNewFolder,
  onNewNotebook,
  onOpenGenerate,
  onImportJsonFile,
  onOpenSettings,
  onResumeSession,
  onDiscardSession,
  onOpenMobileMenu,
}: HomeDocumentsProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('date');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [showBanner, setShowBanner] = useState(true);

  const newMenuRef = useRef<HTMLDivElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) {
        setNewMenuOpen(false);
      }
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const currentFolder = folders.find((f) => f.id === currentFolderId) ?? null;

  const bestScoreByNotebook = useMemo(() => {
    const map: Record<string, string> = {};
    for (const att of attempts) {
      if (att.isMistakeRetry || att.maxScore <= 0) continue;
      const pct = Math.round((att.score / att.maxScore) * 100);
      const prev = map[att.notebookId];
      if (!prev || pct > parseInt(prev, 10)) {
        map[att.notebookId] = `${Math.max(0, pct)}%`;
      }
    }
    return map;
  }, [attempts]);

  const countByFolder = useMemo(() => {
    const map: Record<string, number> = {};
    for (const nb of notebooks) {
      if (nb.folderId) {
        map[nb.folderId] = (map[nb.folderId] ?? 0) + 1;
      }
    }
    return map;
  }, [notebooks]);

  const query = searchQuery.trim().toLowerCase();

  const visibleFolders = useMemo(() => {
    let list = folders.filter((f) =>
      query ? f.name.toLowerCase().includes(query) : f.parentId === currentFolderId
    );
    if (onlyStarred) list = list.filter((f) => f.starred);
    return [...list].sort((a, b) =>
      sortBy === 'name'
        ? a.name.localeCompare(b.name)
        : b.updatedAt - a.updatedAt
    );
  }, [folders, currentFolderId, query, sortBy, onlyStarred]);

  const visibleNotebooks = useMemo(() => {
    let list = notebooks.filter((nb) => {
      if (query) {
        return (
          nb.title.toLowerCase().includes(query) ||
          (nb.subtitle ?? '').toLowerCase().includes(query) ||
          (nb.sourceMaterialName ?? '').toLowerCase().includes(query)
        );
      }
      return nb.folderId === currentFolderId;
    });
    if (onlyStarred) list = list.filter((nb) => nb.starred);
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      if (sortBy === 'questions') return b.questions.length - a.questions.length;
      return b.updatedAt - a.updatedAt;
    });
  }, [notebooks, currentFolderId, query, sortBy, onlyStarred]);

  const sortLabel =
    sortBy === 'date' ? 'Date' : sortBy === 'name' ? 'Name' : 'Questions';

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-white">
      {/* Minimal Top Utility Bar — mirrors Goodnotes top-right Search + Settings */}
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

        <div className="flex items-center gap-1.5">
          {searchOpen ? (
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notebooks & folders..."
                autoFocus
                className="w-40 bg-transparent text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none sm:w-56"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="rounded-full p-2 text-slate-700 transition hover:bg-slate-100"
              aria-label="Search"
              title="Search notebooks & folders"
            >
              <Search className="h-[21px] w-[21px] stroke-[1.8]" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-full p-2 text-slate-700 transition hover:bg-slate-100"
            aria-label="Settings and Gemini API"
            title="Student Name, Exam Settings & Gemini API"
          >
            <Settings className="h-[21px] w-[21px] stroke-[1.8]" />
          </button>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col px-5 pb-6 sm:px-8 lg:px-10">
        {/* Heading + Actions Row (Exact Goodnotes Layout) */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {currentFolder ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeFolder(null)}
                  className="text-[28px] font-bold tracking-tight text-slate-400 transition hover:text-slate-800 sm:text-[32px]"
                >
                  Documents
                </button>
                <ChevronRight className="h-6 w-6 text-slate-400" />
                <h1 className="text-[28px] font-bold tracking-tight text-slate-950 sm:text-[32px]">
                  {currentFolder.name}
                </h1>
              </div>
            ) : (
              <h1 className="text-[30px] font-bold tracking-tight text-slate-950 sm:text-[34px]">
                Documents
              </h1>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Hidden JSON file importer */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJsonFile(file);
                e.target.value = '';
              }}
            />

            {/* Primary Goodnotes blue "+ New" pill button */}
            <div className="relative" ref={newMenuRef}>
              <button
                type="button"
                onClick={() => setNewMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-4 py-2 text-[14px] font-semibold text-white shadow-xs transition hover:bg-[#245cd1] active:scale-[0.98]"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>New</span>
                <ChevronDown className="ml-0.5 h-3.5 w-3.5 opacity-90" />
              </button>

              {newMenuOpen && (
                <div className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-slate-200 bg-white py-2 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(false);
                      onOpenGenerate();
                    }}
                    className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:bg-blue-50/70"
                  >
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#2f6fed]" />
                    <div>
                      <div className="text-[13.5px] font-semibold text-slate-900">
                        Generate from Reference
                      </div>
                      <div className="text-[11.5px] text-slate-500">
                        PDF / Notes → 100 MCQs via Gemini
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50"
                  >
                    <Upload className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
                    <div>
                      <div className="text-[13.5px] font-medium text-slate-900">
                        Import Paper JSON
                      </div>
                      <div className="text-[11.5px] text-slate-500">
                        Load output from AI Pro or chat
                      </div>
                    </div>
                  </button>
                  <div className="my-1.5 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(false);
                      onNewNotebook();
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13.5px] font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <FilePlus2 className="h-4 w-4 text-slate-600" /> Blank Question Notebook
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(false);
                      onNewFolder();
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13.5px] font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <FolderPlus className="h-4 w-4 text-slate-600" /> New Folder
                  </button>
                </div>
              )}
            </div>

            {/* Sort dropdown pill */}
            <div className="relative" ref={sortMenuRef}>
              <button
                type="button"
                onClick={() => setSortMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-2 text-[13.5px] font-medium text-slate-700 transition hover:bg-slate-200/70"
              >
                <span>{sortLabel}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>
              {sortMenuOpen && (
                <div className="absolute right-0 z-30 mt-2 w-36 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                  {(['date', 'name', 'questions'] as SortOption[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setSortBy(opt);
                        setSortMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-[13px] hover:bg-slate-50 ${
                        sortBy === opt
                          ? 'font-semibold text-[#2f6fed]'
                          : 'text-slate-700'
                      }`}
                    >
                      <span>
                        {opt === 'date'
                          ? 'Date'
                          : opt === 'name'
                            ? 'Name'
                            : 'Questions'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Starred filter circle-check toggle matching Goodnotes trailing icon */}
            <button
              type="button"
              onClick={() => setOnlyStarred((prev) => !prev)}
              title={onlyStarred ? 'Showing starred only' : 'Filter starred items'}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                onlyStarred
                  ? 'bg-[#e2ecf9] text-[#2f6fed]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <CheckCircle2 className="h-5 w-5 stroke-[1.8]" />
            </button>
          </div>
        </div>

        {/* Resume active attempt strip (only appears if user paused mid-exam) */}
        {inProgress && (
          <div className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/60 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2f6fed] text-white">
                <Play className="h-4 w-4 fill-white" />
              </div>
              <div>
                <div className="text-[13.5px] font-semibold text-slate-900">
                  Resume {inProgress.mode === 'exam' ? 'Exam' : 'Practice'}:{' '}
                  {inProgress.notebookTitle}
                </div>
                <div className="text-[12px] text-slate-600">
                  Student: {inProgress.studentName || 'Student'} · Question{' '}
                  {inProgress.currentIndex + 1} of {inProgress.questionRefs.length}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDiscardSession(inProgress)}
                className="rounded-full px-3 py-1.5 text-[12.5px] font-medium text-slate-600 hover:bg-white"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => onResumeSession(inProgress)}
                className="rounded-full bg-[#2f6fed] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#245cd1]"
              >
                Resume
              </button>
            </div>
          </div>
        )}

        {/* Active filter pill */}
        {(onlyStarred || query) && (
          <div className="mb-5 flex flex-wrap items-center gap-2 text-[12.5px] text-slate-600">
            {onlyStarred && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 font-medium text-amber-800 ring-1 ring-amber-200">
                Starred only
                <button
                  type="button"
                  onClick={() => setOnlyStarred(false)}
                  className="ml-1 hover:text-amber-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            )}
            {query && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">
                Matching “{searchQuery}”
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="ml-1 hover:text-slate-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            )}
          </div>
        )}

        {/* Main Goodnotes-style Grid: Notebooks & Folders side by side */}
        {visibleNotebooks.length === 0 && visibleFolders.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-[17px] font-semibold text-slate-900">
              {currentFolder ? 'This folder is empty' : 'No matching documents'}
            </h2>
            <p className="mt-1 max-w-sm text-[13.5px] text-slate-500">
              Upload reference material to generate a 100-question notebook, import a
              JSON paper, or move an existing paper into this folder.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenGenerate}
                className="rounded-full bg-[#2f6fed] px-4 py-2 text-[13.5px] font-semibold text-white hover:bg-[#245cd1]"
              >
                + Generate from Reference
              </button>
              <button
                type="button"
                onClick={onNewNotebook}
                className="rounded-full border border-slate-200 px-4 py-2 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Blank Notebook
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 items-start gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
            {visibleNotebooks.map((nb) => (
              <NotebookCard
                key={nb.id}
                notebook={nb}
                folders={folders}
                bestScoreLabel={bestScoreByNotebook[nb.id]}
                onOpen={onOpenNotebook}
                onToggleStar={onToggleStarNotebook}
                onRename={onRenameNotebook}
                onMove={onMoveNotebook}
                onExport={onExportNotebook}
                onDelete={onDeleteNotebook}
              />
            ))}
            {visibleFolders.map((folder) => (
              <FolderCard
                key={folder.id}
                folder={folder}
                itemCount={countByFolder[folder.id] ?? 0}
                onOpen={(f) => onChangeFolder(f.id)}
                onToggleStar={onToggleStarFolder}
                onRename={onRenameFolder}
                onDelete={onDeleteFolder}
              />
            ))}
          </div>
        )}

        {/* Bottom minimal banner — directly adapted from Goodnotes bottom bar */}
        {showBanner && (
          <div className="mt-auto pt-12">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.03)]">
              <div className="flex items-start gap-3.5 sm:items-center">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
                  <Sparkles className="h-4 w-4 text-[#2f6fed]" />
                </div>
                <div>
                  <div className="text-[13.5px] font-semibold text-slate-900">
                    {OFFICIAL_EXAM_INFO.title} ({OFFICIAL_EXAM_INFO.advtNo}) ·{' '}
                    <span className="text-[#2f6fed]">
                      {daysLeft > 0 ? `${daysLeft} days left` : '09 Jan 2027'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-slate-500">
                    Student:{' '}
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-[#2f6fed]"
                    >
                      {studentName || 'Click to enter name'}
                    </button>{' '}
                    · {OFFICIAL_EXAM_INFO.crtQuestions} Qs / {OFFICIAL_EXAM_INFO.totalMarks}{' '}
                    Marks · 2 hrs · −⅓ penalty · {OFFICIAL_EXAM_INFO.medium}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBanner(false)}
                  className="rounded-full border border-slate-200 px-3.5 py-1.5 text-[12.5px] font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={onOpenGenerate}
                  className="rounded-full bg-[#2f6fed] px-4 py-1.5 text-[12.5px] font-semibold text-white transition hover:bg-[#245cd1]"
                >
                  Add Reference Material
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
