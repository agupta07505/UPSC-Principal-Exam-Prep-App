import { useRef, useState } from 'react';
import {
  AlertCircle,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CoverStyle,
  Folder,
  Notebook,
  SyllabusCategory,
} from '../types/schema';
import { SYLLABUS_HEADS } from '../data/syllabus';
import { extractTextFromFile } from '../services/pdfParser';
import { generateQuestionsWithGemini } from '../services/gemini';

interface GenerateModalProps {
  settings: AppSettings;
  folders: Folder[];
  initialFolderId: string | null;
  initialCount?: number;
  initialTitle?: string;
  initialExtraPrompt?: string;
  onClose: () => void;
  onCreatedNotebook: (notebook: Notebook) => void;
}

export function GenerateModal({
  settings,
  folders,
  initialFolderId,
  initialCount = 100,
  initialTitle = '',
  initialExtraPrompt = '',
  onClose,
  onCreatedNotebook,
}: GenerateModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [sourceName, setSourceName] = useState('');
  const [referenceText, setReferenceText] = useState('');
  const [totalQuestions, setTotalQuestions] = useState(initialCount);
  const [category, setCategory] = useState<SyllabusCategory>('educational-policies');
  const [folderId, setFolderId] = useState<string>(initialFolderId ?? '');
  const [coverStyle, setCoverStyle] = useState<CoverStyle>('minimal-blue');
  const [extraInstructions, setExtraInstructions] = useState(initialExtraPrompt);

  const [parsing, setParsing] = useState(false);
  const [parseStatus, setParseStatus] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState<{
    completed: number;
    target: number;
    status: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [setupPopupOpen, setSetupPopupOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleFileChange = async (file: File) => {
    setError('');
    setParsing(true);
    setParseStatus(`Reading ${file.name}...`);
    try {
      const parsed = await extractTextFromFile(file, (page, total) => {
        setParseStatus(`Reading page ${page} of ${total}...`);
      });
      setSourceName(parsed.fileName);
      setReferenceText(parsed.text);
      if (!title.trim()) {
        const cleanTitle = parsed.fileName
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ');
        setTitle(`${cleanTitle} (${totalQuestions} Qs)`);
      }
      setParseStatus(`${parsed.pageCount} page${parsed.pageCount === 1 ? '' : 's'} loaded`);
    } catch (err) {
      setError(
        `Could not read file: ${err instanceof Error ? err.message : String(err)}`
      );
      setParseStatus('');
    } finally {
      setParsing(false);
    }
  };

  const handleGenerate = async () => {
    setError('');
    if (!settings.geminiApiKey.trim()) {
      setSetupPopupOpen(true);
      return;
    }
    if (!referenceText.trim()) {
      setError('Upload a PDF/TXT file or paste text first.');
      return;
    }
    const finalTitle = title.trim() || `Reference Set (${totalQuestions} Qs)`;

    setGenerating(true);
    abortRef.current = new AbortController();
    setGenProgress({
      completed: 0,
      target: totalQuestions,
      status: 'Starting...',
    });

    try {
      const questions = await generateQuestionsWithGemini({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel,
        title: finalTitle,
        referenceText,
        totalQuestions,
        batchSize: settings.defaultBatchSize || 20,
        defaultCategory: category,
        extraInstructions: extraInstructions.trim() || undefined,
        signal: abortRef.current.signal,
        onProgress: (info) =>
          setGenProgress({
            completed: info.completed,
            target: info.target,
            status: info.status,
          }),
      });

      const now = Date.now();
      const nb: Notebook = {
        id: `nb-${now.toString(36)}`,
        title: finalTitle,
        subtitle: `${questions.length} MCQs · ${sourceName || 'Notes'}`,
        folderId: folderId || null,
        coverStyle,
        starred: false,
        isSample: false,
        sourceMaterialName: sourceName || 'Notes',
        examConfig: {
          durationMinutes: Math.max(10, questions.length),
          marksPerQuestion: questions.length === 120 ? 2.5 : 3,
          negativeFraction: 1 / 3,
          bilingual: false,
        },
        questions,
        createdAt: now,
        updatedAt: now,
      };
      onCreatedNotebook(nb);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="flex items-center gap-2 text-[18px] font-bold text-slate-950">
            <Sparkles className="h-5 w-5 text-[#2f6fed]" />
            Generate Questions
          </h2>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close generator"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., GFR 2017 Set"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-[13.5px] focus:border-[#2f6fed] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                Folder
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13.5px] focus:border-[#2f6fed] focus:outline-none"
              >
                <option value="">Documents</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                Questions
              </label>
              <div className="flex items-center gap-1">
                {[25, 50, 100].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTotalQuestions(n)}
                    className={`rounded-lg px-2 py-1.5 text-[12px] font-semibold ${
                      totalQuestions === n
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={totalQuestions}
                  onChange={(e) => setTotalQuestions(Number(e.target.value))}
                  className="w-14 rounded-lg border border-slate-200 px-1.5 py-1.5 text-center text-[12px]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                Topic
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SyllabusCategory)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[13px] focus:border-[#2f6fed] focus:outline-none"
              >
                {SYLLABUS_HEADS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                Cover
              </label>
              <select
                value={coverStyle}
                onChange={(e) => setCoverStyle(e.target.value as CoverStyle)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[13px] focus:border-[#2f6fed] focus:outline-none"
              >
                <option value="geometric-white">White</option>
                <option value="minimal-blue">Blue</option>
                <option value="academic-cream">Cream</option>
                <option value="emerald-grid">Grid</option>
                <option value="ruled-navy">Ruled</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[12.5px] font-semibold text-slate-700">
                Reference Material
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileChange(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={parsing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[12px] font-medium text-slate-700 hover:bg-slate-50"
              >
                {parsing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Upload PDF / File
              </button>
            </div>
            {parseStatus && (
              <div className="mb-2 flex items-center gap-1.5 text-[12px] text-emerald-700">
                <FileText className="h-3.5 w-3.5" />
                {parseStatus}
              </div>
            )}
            <textarea
              rows={6}
              value={referenceText}
              onChange={(e) => setReferenceText(e.target.value)}
              placeholder="Paste notes here or upload a PDF/TXT file..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-[13px] text-slate-800 focus:border-[#2f6fed] focus:bg-white focus:outline-none"
            />
          </div>

          <input
            type="text"
            value={extraInstructions}
            onChange={(e) => setExtraInstructions(e.target.value)}
            placeholder="Optional focus (e.g., rules, dates, exceptions)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[12.5px] focus:border-[#2f6fed] focus:outline-none"
          />

          {genProgress && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
              <div className="flex items-center justify-between text-[12.5px] font-semibold text-slate-900">
                <span className="flex items-center gap-2">
                  {generating && <Loader2 className="h-4 w-4 animate-spin text-[#2f6fed]" />}
                  {genProgress.status}
                </span>
                <span className="text-[#2f6fed]">
                  {genProgress.completed}/{genProgress.target}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-[#2f6fed] transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((genProgress.completed / Math.max(1, genProgress.target)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[12.5px] text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            className="rounded-full border border-slate-200 px-4 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
          >
            {generating ? 'Stop' : 'Cancel'}
          </button>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-[#245cd1] disabled:opacity-45"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Generating...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" /> Generate {totalQuestions} Qs
              </>
            )}
          </button>
        </div>
      </div>

      {/* Popup alert when API key is not configured yet */}
      {setupPopupOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-[16px] font-bold text-slate-950">
              <AlertCircle className="h-5 w-5 text-amber-500" />
              API Key Not Set
            </div>
            <p className="mt-2 text-[13.5px] text-slate-600">
              Please add your Gemini API key in <strong>Settings &amp; API</strong>{' '}
              from the sidebar first.
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setSetupPopupOpen(false)}
                className="rounded-full bg-[#2f6fed] px-5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#245cd1]"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
