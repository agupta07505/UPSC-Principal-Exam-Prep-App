import { useState, useRef, useEffect } from 'react';
import {
  BookOpen,
  Calculator,
  ChevronDown,
  FileText,
  FolderOpen,
  GraduationCap,
  Landmark,
  Laptop,
  Pencil,
  Shield,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import type { Folder, FolderColor, FolderIcon } from '../types/schema';

interface FolderCardProps {
  folder: Folder;
  itemCount: number;
  onOpen: (folder: Folder) => void;
  onToggleStar: (folder: Folder) => void;
  onRename: (folder: Folder) => void;
  onDelete: (folder: Folder) => void;
}

const COLOR_MAP: Record<
  FolderColor,
  { back: string; front: string; stroke: string; iconColor: string }
> = {
  blue: {
    back: '#69C2EE',
    front: '#82D1F7',
    stroke: '#5BB6E3',
    iconColor: 'text-[#217097]/75',
  },
  yellow: {
    back: '#ECD056',
    front: '#F7E17F',
    stroke: '#DEC14A',
    iconColor: 'text-[#876D14]/75',
  },
  mint: {
    back: '#6EC8A3',
    front: '#8BDABA',
    stroke: '#5CB892',
    iconColor: 'text-[#1D6B4E]/75',
  },
  lavender: {
    back: '#A996EA',
    front: '#C2B3F4',
    stroke: '#9985E0',
    iconColor: 'text-[#4C3894]/75',
  },
  peach: {
    back: '#ECA98A',
    front: '#F7C2A8',
    stroke: '#E09A79',
    iconColor: 'text-[#8C4525]/75',
  },
};

function renderFolderIcon(icon: FolderIcon, className: string) {
  switch (icon) {
    case 'landmark':
      return <Landmark className={className} />;
    case 'file':
      return <FileText className={className} />;
    case 'graduation':
      return <GraduationCap className={className} />;
    case 'laptop':
      return <Laptop className={className} />;
    case 'calculator':
      return <Calculator className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

export function FolderCard({
  folder,
  itemCount,
  onOpen,
  onToggleStar,
  onRename,
  onDelete,
}: FolderCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const palette = COLOR_MAP[folder.color] ?? COLOR_MAP.blue;

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const dateLabel = new Date(folder.updatedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="group relative flex flex-col items-center">
      {/* Goodnotes-style rounded SVG folder */}
      <button
        type="button"
        onClick={() => onOpen(folder)}
        className="relative flex aspect-[4/3.6] w-full max-w-[152px] items-center justify-center rounded-xl transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none"
      >
        <svg
          viewBox="0 0 180 148"
          className="h-full w-full drop-shadow-[0_2px_6px_rgba(15,23,42,0.06)]"
          aria-hidden="true"
        >
          {/* Back tab */}
          <path
            d="M10 26C10 17.1634 17.1634 10 26 10H64C69.4 10 74.4 12.7 77.3 17.2L83 26H154C162.837 26 170 33.1634 170 42V122C170 130.837 162.837 138 154 138H26C17.1634 138 10 130.837 10 122V26Z"
            fill={palette.back}
          />
          {/* Front flap */}
          <rect
            x="10"
            y="34"
            width="160"
            height="104"
            rx="16"
            fill={palette.front}
            stroke={palette.stroke}
            strokeWidth="0.6"
          />
        </svg>

        {/* Minimal centered folder icon */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pt-5">
          {renderFolderIcon(
            folder.icon,
            `h-8 w-8 stroke-[1.7] ${palette.iconColor}`
          )}
        </div>

        {/* Star icon — top-right corner just like Goodnotes */}
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            onToggleStar(folder);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onToggleStar(folder);
            }
          }}
          title={folder.starred ? 'Remove from starred' : 'Star folder'}
          className={`absolute top-5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full transition ${
            folder.starred
              ? 'bg-white/85 text-amber-500 shadow-xs'
              : 'text-white/90 hover:bg-white/30'
          }`}
        >
          <Star
            className="h-4 w-4"
            fill={folder.starred ? '#f59e0b' : 'rgba(255,255,255,0.22)'}
            strokeWidth={folder.starred ? 1.8 : 2}
          />
        </span>
      </button>

      {/* Title + dropdown chevron */}
      <div className="relative mt-2 flex max-w-full items-center gap-0.5" ref={menuRef}>
        <button
          type="button"
          onClick={() => onOpen(folder)}
          className="truncate text-[13.5px] font-medium text-slate-900 hover:text-[#2f6fed]"
        >
          {folder.name}
        </button>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          aria-label={`Folder options for ${folder.name}`}
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        {menuOpen && (
          <div className="absolute top-full left-1/2 z-30 mt-1.5 w-40 -translate-x-1/2 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpen(folder);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
            >
              <FolderOpen className="h-4 w-4 text-slate-500" /> Open
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onRename(folder);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-4 w-4 text-slate-500" /> Rename
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onToggleStar(folder);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-50"
            >
              <Star className="h-4 w-4 text-slate-500" />{' '}
              {folder.starred ? 'Unstar' : 'Star'}
            </button>
            <div className="my-1 border-t border-slate-100" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete(folder);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          </div>
        )}
      </div>

      {/* Subtle metadata timestamp */}
      <div className="mt-0.5 text-center text-[11px] text-slate-400">
        {itemCount} {itemCount === 1 ? 'paper' : 'papers'} · {dateLabel}
      </div>
    </div>
  );
}
