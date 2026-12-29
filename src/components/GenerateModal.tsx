import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Info,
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
import { buildGeminiAppPrompt } from '../data/commands';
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
  onOpenSettings: () => void;
  onCreatedNotebook: (notebook: Notebook) => void;
  onImportRawJson: (raw: string, folderId: string | null) => Promise<void>;
}

export function GenerateModal({
  settings,
  folders,
  initialFolderId,
  initialCount = 100,
  initialTitle = '',
  initialExtraPrompt = '',
  onClose,
  onOpenSettings,
  onCreatedNotebook,
  onImportRawJson,
}: GenerateModalProps) {
  const [tab, setTab] = useState<'api' | 'jio-pro'>(
    settings.geminiApiKey ? 'api' : 'jio-pro'
  );
  const [title, setTitle] = useState(initialTitle);
  const [sourceName, setSourceName] = useState('');
  const [referenceText, setReferenceText] = useState('');
  const [totalQuestions, setTotalQuestions] = useState(initialCount);
  const [category, setCategory] = useState<SyllabusCategory>('educational-policies');
  const [folderId, setFolderId] = useState<string>(initialFolderId ?? '');
  const [coverStyle, setCoverStyle] = useState<CoverStyle>('minimal-blue');
  const [bilingual, setBilingual] = useState(true);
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
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [pastedJson, setPastedJson] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleFileChange = async (file: File) => {
    setError('');
    setParsing(true);
    setParseStatus(`Reading ${file.name}...`);
    try {
      const parsed = await extractTextFromFile(file, (page, total) => {
        setParseStatus(`Extracting text from page ${page} of ${total}...`);
      });
      setSourceName(parsed.fileName);
      setReferenceText(parsed.text);
      if (!title.trim()) {
        const cleanTitle = parsed.fileName
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ');
        setTitle(`${cleanTitle} (${totalQuestions} Qs)`);
      }
      setParseStatus(
        `Loaded ${parsed.pageCount} page${parsed.pageCount === 1 ? '' : 's'} · ${Math.round(parsed.charCount / 1000)}k characters`
      );
    } catch (err) {
      setError(
        `Could not read file: ${err instanceof Error ? err.message : String(err)}`
      );
      setParseStatus('');
    } finally {
      setParsing(false);
    }
  };

  const handleGenerateDirect = async () => {
    setError('');
    if (!settings.geminiApiKey.trim()) {
      setError('Add your Google AI Studio API key in Settings first, or switch to the Jio AI Pro tab.');
      return;
    }
    if (!referenceText.trim()) {
      setError('Please upload a PDF/TXT file or paste reference material text.');
      return;
    }
    const finalTitle = title.trim() || `Reference Revision (${totalQuestions} Qs)`;

    setGenerating(true);
    abortRef.current = new AbortController();
    setGenProgress({
      completed: 0,
      target: totalQuestions,
      status: 'Starting Gemini batch generator...',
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
        bilingual,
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
        subtitle: `${questions.length} AI-generated MCQs from ${sourceName || 'reference material'}`,
        folderId: folderId || null,
        coverStyle,
        starred: false,
        isSample: false,
        sourceMaterialName: sourceName || 'Pasted Reference Material',
        examConfig: {
          durationMinutes: Math.max(10, questions.length),
          marksPerQuestion: questions.length === 120 ? 2.5 : 3,
          negativeFraction: 1 / 3,
          bilingual,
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

  const handleCopyForGeminiApp = async () => {
    const prompt = buildGeminiAppPrompt(
      title.trim() || 'UPSC Principal Reference Revision',
      totalQuestions,
      referenceText.slice(0, 120000),
      extraInstructions
    );
    await navigator.clipboard.writeText(prompt);
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleImportPasted = async () => {
    setError('');
    if (!pastedJson.trim()) {
      setError('Paste the JSON output from Gemini App first.');
      return;
    }
    try {
      await onImportRawJson(pastedJson, folderId || null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-[19px] font-bold text-slate-950">
              <Sparkles className="h-5 w-5 text-[#2f6fed]" />
              Generate Question Notebook
            </h2>
            <p className="mt-0.5 text-[12.5px] text-slate-500">
              Upload any PDF, chapter, or rulebook to build a deep MCQ revision set.
            </p>
          </div>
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

        {/* Mode Tabs */}
        <div className="flex gap-2 border-b border-slate-100 bg-slate-50/60 px-6 py-2.5">
          <button
            type="button"
            onClick={() => setTab('api')}
            className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              tab === 'api'
                ? 'bg-[#2f6fed] text-white'
                : 'text-slate-600 hover:bg-white'
            }`}
          >
            Direct Gemini API
          </button>
          <button
            type="button"
            onClick={() => setTab('jio-pro')}
            className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              tab === 'jio-pro'
                ? 'bg-[#2f6fed] text-white'
                : 'text-slate-600 hover:bg-white'
            }`}
          >
            Use Jio AI Pro (Gemini App)
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Accurate Jio AI Pro note */}
          {tab === 'jio-pro' ? (
            <div className="flex gap-3 rounded-xl border border-blue-200/80 bg-blue-50/60 p-3.5 text-[12.5px] leading-relaxed text-slate-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2f6fed]" />
              <div>
                <span className="font-semibold text-slate-900">
                  Best for Jio Google AI Pro subscribers:
                </span>{' '}
                Your Jio AI Pro plan unlocks high-limit uploads inside the{' '}
                <strong>Gemini web/mobile app</strong> (not developer API keys in AI
                Studio). Copy the ready-made prompt below, attach your PDF in{' '}
                <a
                  href="https://gemini.google.com"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#2f6fed] underline"
                >
                  gemini.google.com
                </a>
                , then paste the JSON reply below to create your interactive notebook!
              </div>
            </div>
          ) : !settings.geminiApiKey ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-[12.5px] text-amber-900">
              <span>
                No Gemini API key linked yet. Add a free/paid key from Google AI Studio
                (separate from Jio AI Pro).
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
              >
                Open API Settings
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-emerald-50/60 px-3.5 py-2.5 text-[12px] text-emerald-800 ring-1 ring-emerald-200/70">
              <span>
                Using model <strong>{settings.geminiModel}</strong> · Batched by{' '}
                {settings.defaultBatchSize} Qs with automatic rate-limit cooldown.
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="font-semibold underline hover:text-emerald-950"
              >
                Change
              </button>
            </div>
          )}

          {/* Reference Metadata Row */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                Notebook Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., GFR 2017 Complete Revision"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-[13.5px] focus:border-[#2f6fed] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                Save to Folder
              </label>
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13.5px] focus:border-[#2f6fed] focus:outline-none"
              >
                <option value="">Documents (Home)</option>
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
                Questions Count
              </label>
              <div className="flex items-center gap-1.5">
                {[25, 50, 100].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTotalQuestions(n)}
                    className={`rounded-lg px-2.5 py-1.5 text-[12px] font-semibold ${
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
                  className="w-16 rounded-lg border border-slate-200 px-2 py-1.5 text-center text-[12.5px]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-slate-700">
                Primary Topic
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SyllabusCategory)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[13px] focus:border-[#2f6fed] focus:outline-none"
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
                Cover Style
              </label>
              <select
                value={coverStyle}
                onChange={(e) => setCoverStyle(e.target.value as CoverStyle)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[13px] focus:border-[#2f6fed] focus:outline-none"
              >
                <option value="geometric-white">Geometric White</option>
                <option value="minimal-blue">Minimal Blue</option>
                <option value="academic-cream">Academic Cream</option>
                <option value="emerald-grid">Emerald Grid</option>
                <option value="ruled-navy">Ruled Paper</option>
              </select>
            </div>
          </div>

          {/* Upload PDF / Text Area */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[12.5px] font-semibold text-slate-700">
                Reference Material (PDF, TXT, MD or paste text)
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
              rows={tab === 'jio-pro' ? 4 : 6}
              value={referenceText}
              onChange={(e) => setReferenceText(e.target.value)}
              placeholder={
                tab === 'jio-pro'
                  ? 'Optional: paste text here to embed in prompt, OR leave blank and attach your PDF directly in Gemini app.'
                  : 'Paste notes/rules text here or click "Upload PDF / File" above...'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-[13px] text-slate-800 focus:border-[#2f6fed] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={extraInstructions}
              onChange={(e) => setExtraInstructions(e.target.value)}
              placeholder="Optional focus (e.g., focus heavily on exceptions, dates & OMs)"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-[12.5px] focus:border-[#2f6fed] focus:outline-none"
            />
            <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-slate-700">
              <input
                type="checkbox"
                checked={bilingual}
                onChange={(e) => setBilingual(e.target.checked)}
                className="rounded border-slate-300 text-[#2f6fed]"
              />
              Bilingual (EN + HI)
            </label>
          </div>

          {/* Jio AI Pro Step 2: Copy Prompt + Paste JSON */}
          {tab === 'jio-pro' && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13px] font-semibold text-slate-900">
                  Step 1: Copy prompt & run inside Gemini App (Jio AI Pro)
                </div>
                <button
                  type="button"
                  onClick={handleCopyForGeminiApp}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-slate-800"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Prompt
                    </>
                  )}
                </button>
              </div>
              <div className="border-t border-slate-200/80 pt-3">
                <label className="mb-1.5 block text-[13px] font-semibold text-slate-900">
                  Step 2: Paste JSON result here
                </label>
                <textarea
                  rows={4}
                  value={pastedJson}
                  onChange={(e) => setPastedJson(e.target.value)}
                  placeholder='Paste the complete JSON output returned by Gemini here...'
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-[12px] text-slate-800 focus:border-[#2f6fed] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Generation Progress */}
          {genProgress && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
              <div className="flex items-center justify-between text-[13px] font-semibold text-slate-900">
                <span className="flex items-center gap-2">
                  {generating && <Loader2 className="h-4 w-4 animate-spin text-[#2f6fed]" />}
                  {genProgress.status}
                </span>
                <span className="text-[#2f6fed]">
                  {genProgress.completed}/{genProgress.target}
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white">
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
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-[12.5px] text-rose-800">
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

          {tab === 'api' ? (
            <button
              type="button"
              disabled={generating || !settings.geminiApiKey}
              onClick={handleGenerateDirect}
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
          ) : (
            <button
              type="button"
              disabled={!pastedJson.trim()}
              onClick={handleImportPasted}
              className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-[#245cd1] disabled:opacity-45"
            >
              <Upload className="h-4 w-4" /> Import & Save Notebook
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
