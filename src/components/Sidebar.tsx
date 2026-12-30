import {
  AlertCircle,
  BarChart3,
  Bookmark,
  FileText,
  LogOut,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/schema';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  savedCount: number;
  unmasteredMistakeCount: number;
  studentName: string;
  daysLeft: number;
  hasApiKey: boolean;
  onOpenSettings: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof FileText;
}> = [
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'mistakes', label: 'Mistakes', icon: AlertCircle },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'commands', label: 'Commands', icon: Sparkles },
];

export function Sidebar({
  active,
  onSelect,
  savedCount,
  unmasteredMistakeCount,
  studentName,
  daysLeft,
  hasApiKey,
  onOpenSettings,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (section: NavSection) => {
    onSelect(section);
    onCloseMobile();
  };

  const sidebarContent = (
    <aside className="flex h-full w-[240px] flex-col bg-[#f5f6f8] px-3 py-5 text-slate-800 select-none">
      {/* Wordmark — Goodnotes style */}
      <div className="mb-7 flex items-center justify-between px-3">
        <button
          type="button"
          onClick={() => handleSelect('documents')}
          className="text-left focus:outline-none"
        >
          <div className="text-[24px] font-bold tracking-tight text-slate-950 leading-none">
            PrepNotes
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-500">
            UPSC Principal · 09 Jan 2027
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="flex-1 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelect(id)}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[14.5px] transition-colors ${
                isActive
                  ? 'bg-[#e2ecf9] font-semibold text-slate-950'
                  : 'font-medium text-slate-700 hover:bg-slate-200/60 hover:text-slate-950'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-[19px] w-[19px] stroke-[1.9] ${
                    isActive ? 'text-[#2f6fed]' : 'text-slate-600'
                  }`}
                />
                <span>{label}</span>
              </span>

              {id === 'saved' && savedCount > 0 && (
                <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-600 shadow-xs">
                  {savedCount}
                </span>
              )}
              {id === 'mistakes' && unmasteredMistakeCount > 0 && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                  {unmasteredMistakeCount}
                </span>
              )}
            </button>
          );
        })}

        <div className="my-4 border-t border-slate-200/80" />

        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenSettings();
          }}
          className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[14.5px] font-medium text-slate-700 transition-colors hover:bg-slate-200/60 hover:text-slate-950"
        >
          <span className="flex items-center gap-3">
            <Settings className="h-[19px] w-[19px] stroke-[1.9] text-slate-600" />
            <span>Settings & API</span>
          </span>
          {hasApiKey && (
            <span
              className="h-2 w-2 rounded-full bg-emerald-500"
              title="Gemini API key configured"
            />
          )}
        </button>
      </nav>

      {/* Bottom minimalist student card + Sign Out */}
      <div className="mt-4 pt-3">
        <div className="flex w-full items-center gap-2.5 rounded-xl bg-white/80 px-3 py-2.5 text-left ring-1 ring-slate-200/80">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e2ecf9] text-[#2f6fed]">
            <User className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-slate-900">
              {studentName}
            </div>
            <div className="text-[11px] text-slate-500">
              {daysLeft > 0
                ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} to exam`
                : daysLeft === 0
                  ? 'Exam day today'
                  : 'Exam date passed'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onLogout();
            }}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden h-screen shrink-0 border-r border-slate-200/70 lg:sticky lg:top-0 lg:block no-print">
        {sidebarContent}
      </div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full shadow-xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
