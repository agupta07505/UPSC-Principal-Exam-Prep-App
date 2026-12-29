import { useState } from 'react';
import { User, X } from 'lucide-react';
import type {
  CoverStyle,
  Folder,
  FolderColor,
  FolderIcon,
  Notebook,
} from '../types/schema';
import { EXAM_PRESETS } from '../data/syllabus';

export function NewFolderModal({
  parentId,
  onClose,
  onCreate,
}: {
  parentId: string | null;
  onClose: () => void;
  onCreate: (folder: Folder) => void;
}) {
  const [name, setName] = useState('');
  const [color, setColor] = useState<FolderColor>('blue');
  const [icon, setIcon] = useState<FolderIcon>('book');

  const colors: Array<{ id: FolderColor; hex: string }> = [
    { id: 'blue', hex: '#82D1F7' },
    { id: 'yellow', hex: '#F7E17F' },
    { id: 'mint', hex: '#8BDABA' },
    { id: 'lavender', hex: '#C2B3F4' },
    { id: 'peach', hex: '#F7C2A8' },
  ];

  const icons: FolderIcon[] = [
    'book',
    'graduation',
    'landmark',
    'file',
    'laptop',
    'calculator',
    'shield',
    'sparkles',
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = Date.now();
    onCreate({
      id: `folder-${now.toString(36)}`,
      name: name.trim(),
      color,
      icon,
      parentId,
      starred: false,
      createdAt: now,
      updatedAt: now,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-slate-950">New Folder</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
              Folder Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Samagra Shiksha"
              autoFocus
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-[14px] focus:border-[#2f6fed] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-slate-700">
              Color
            </label>
            <div className="flex gap-2.5">
              {colors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.id)}
                  className={`h-8 w-8 rounded-full transition ${
                    color === c.id ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                  }`}
                  style={{ backgroundColor: c.hex }}
                  aria-label={c.id}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-slate-700">
              Icon
            </label>
            <div className="flex flex-wrap gap-1.5">
              {icons.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className={`rounded-lg px-2.5 py-1 text-[11.5px] font-medium capitalize ${
                    icon === ic
                      ? 'bg-[#e2ecf9] text-[#2f6fed]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 px-4 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="rounded-full bg-[#2f6fed] px-5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#245cd1] disabled:opacity-40"
          >
            Create
          </button>
        </div>
      </form>
    </div>
  );
}

export function NewNotebookModal({
  folderId,
  onClose,
  onCreate,
}: {
  folderId: string | null;
  onClose: () => void;
  onCreate: (notebook: Notebook) => void;
}) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [presetId, setPresetId] = useState<string>(EXAM_PRESETS[0].id);
  const [coverStyle, setCoverStyle] = useState<CoverStyle>('geometric-white');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const preset =
      EXAM_PRESETS.find((p) => p.id === presetId) ?? EXAM_PRESETS[0];
    const now = Date.now();
    onCreate({
      id: `nb-${now.toString(36)}`,
      title: title.trim(),
      subtitle: subtitle.trim() || preset.label,
      folderId,
      coverStyle,
      starred: false,
      isSample: false,
      examConfig: {
        durationMinutes: preset.durationMinutes,
        marksPerQuestion: preset.marksPerQuestion,
        negativeFraction: preset.negativeFraction,
        bilingual: true,
      },
      questions: [],
      createdAt: now,
      updatedAt: now,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-slate-950">
            New Question Notebook
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
              Notebook Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., CCS Conduct Rules — Set 1"
              autoFocus
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-[14px] focus:border-[#2f6fed] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
              Source / Subtitle (optional)
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Reference book or PDF name"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-[13.5px] focus:border-[#2f6fed] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
              Exam Marking Preset
            </label>
            <select
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] focus:border-[#2f6fed] focus:outline-none"
            >
              {EXAM_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-slate-700">
              Cover Design
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['geometric-white', 'Geometric'],
                  ['minimal-blue', 'Blue'],
                  ['academic-cream', 'Cream'],
                  ['emerald-grid', 'Grid'],
                  ['ruled-navy', 'Ruled'],
                ] as Array<[CoverStyle, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCoverStyle(id)}
                  className={`rounded-lg px-3 py-1.5 text-[12px] font-medium ${
                    coverStyle === id
                      ? 'bg-[#e2ecf9] text-[#2f6fed]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 px-4 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className="rounded-full bg-[#2f6fed] px-5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#245cd1] disabled:opacity-40"
          >
            Create Notebook
          </button>
        </div>
      </form>
    </div>
  );
}

export function RenameModal({
  label,
  initialValue,
  onClose,
  onSave,
}: {
  label: string;
  initialValue: string;
  onClose: () => void;
  onSave: (newName: string) => void;
}) {
  const [value, setValue] = useState(initialValue);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    onSave(value.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <h2 className="text-[17px] font-bold text-slate-950">Rename {label}</h2>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
          className="mt-3 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-[14px] focus:border-[#2f6fed] focus:outline-none"
        />
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 px-4 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!value.trim()}
            className="rounded-full bg-[#2f6fed] px-5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#245cd1]"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}

export function WelcomeNameModal({
  onSubmitName,
  onSkip,
}: {
  onSubmitName: (name: string) => void;
  onSkip: () => void;
}) {
  const [name, setName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onSkip();
      return;
    }
    onSubmitName(name.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-2xl"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e2ecf9] text-[#2f6fed]">
          <User className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-[22px] font-bold tracking-tight text-slate-950">
          Welcome to PrepNotes
        </h2>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-500">
          Built for the{' '}
          <strong className="text-slate-800">UPSC Principal Exam (09 Jan 2027)</strong>.
          Enter the student’s name so it appears on every exam paper and report.
        </p>

        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Student name"
          autoFocus
          className="mt-5 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#2f6fed] focus:ring-2 focus:ring-blue-100 focus:outline-none"
        />

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onSkip}
            className="rounded-full px-4 py-2 text-[13.5px] font-medium text-slate-500 hover:bg-slate-100"
          >
            Skip for now
          </button>
          <button
            type="submit"
            className="rounded-full bg-[#2f6fed] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-[#245cd1]"
          >
            Continue
          </button>
        </div>
      </form>
    </div>
  );
}
