import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings } from '../types/schema';
import {
  listAvailableGeminiModels,
  type GeminiModelInfo,
} from '../services/gemini';

interface SettingsModalProps {
  settings: AppSettings;
  onSave: (updated: AppSettings) => void;
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onSave,
  onExportBackup,
  onImportBackup,
  onClose,
}: SettingsModalProps) {
  const [examDate, setExamDate] = useState(settings.examDate);
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey);
  const [geminiModel, setGeminiModel] = useState(settings.geminiModel);
  const [defaultBatchSize, setDefaultBatchSize] = useState(
    settings.defaultBatchSize
  );
  const [showKey, setShowKey] = useState(false);

  const [models, setModels] = useState<GeminiModelInfo[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleVerifyKey = async () => {
    setKeyStatus(null);
    if (!geminiApiKey.trim()) {
      setKeyStatus({ ok: false, message: 'Paste an API key first.' });
      return;
    }
    setLoadingModels(true);
    try {
      const list = await listAvailableGeminiModels(geminiApiKey);
      setModels(list);
      if (list.length > 0 && !list.some((m) => m.name === geminiModel)) {
        setGeminiModel(list[0].name);
      }
      setKeyStatus({
        ok: true,
        message: `Connected! Found ${list.length} available Gemini models.`,
      });
    } catch (err) {
      setKeyStatus({
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...settings,
      studentName: 'Surya Nath',
      examDate,
      geminiApiKey: geminiApiKey.trim(),
      geminiModel: geminiModel.trim() || 'gemini-3.8-flash',
      defaultLanguage: 'en',
      defaultBatchSize: Math.max(5, Math.min(25, defaultBatchSize || 20)),
      hasOnboardedName: true,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-[19px] font-bold text-slate-950">
            Settings & API
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-6 overflow-y-auto px-6 py-5"
        >
          {/* Exam Date */}
          <section className="space-y-3">
            <h3 className="text-[13.5px] font-bold text-slate-900">
              Exam Schedule
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-slate-600">
                  Student
                </label>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[14px] font-semibold text-slate-800">
                  {settings.studentName}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-slate-600">
                  Exam Date
                </label>
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-[14px] focus:border-[#2f6fed] focus:outline-none"
                />
              </div>
            </div>
          </section>

          <hr className="border-slate-100" />

          {/* Gemini API Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-slate-900">
                <KeyRound className="h-4 w-4 text-[#2f6fed]" />
                Google Gemini API
              </h3>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2f6fed] hover:underline"
              >
                Get API Key <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="flex gap-2.5 rounded-xl border border-blue-200/80 bg-blue-50/50 p-3.5 text-[12px] leading-relaxed text-slate-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2f6fed]" />
              <div>
                <strong>Note on Jio AI Pro plan:</strong> Consumer{' '}
                <em>Jio Google AI Pro</em> boosts limits inside the{' '}
                <strong>Gemini app</strong>, not Google AI Studio API keys. You can
                paste a Free Tier / billed Google AI Studio key below (stored only
                on this device), or use the{' '}
                <strong>“Use Jio AI Pro (Gemini App)”</strong> tab in Generate.
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-slate-600">
                Gemini API Key (saved locally in browser IndexedDB only)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={geminiApiKey}
                    onChange={(e) => setGeminiApiKey(e.target.value)}
                    placeholder="AIza..."
                    className="w-full rounded-xl border border-slate-200 py-2 pr-10 pl-3.5 font-mono text-[13px] focus:border-[#2f6fed] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label="Toggle API key visibility"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={loadingModels}
                  onClick={handleVerifyKey}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {loadingModels ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Verify
                </button>
              </div>
              {keyStatus && (
                <p
                  className={`mt-1.5 flex items-center gap-1 text-[12px] ${
                    keyStatus.ok ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {keyStatus.ok && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {keyStatus.message}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-slate-600">
                  Gemini Model
                </label>
                {models.length > 0 ? (
                  <select
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] focus:border-[#2f6fed] focus:outline-none"
                  >
                    {models.map((m) => (
                      <option key={m.name} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                    placeholder="gemini-3.8-flash"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-[13px] focus:border-[#2f6fed] focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-slate-600">
                  Batch Size (for Free Tier safety)
                </label>
                <select
                  value={defaultBatchSize}
                  onChange={(e) => setDefaultBatchSize(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] focus:border-[#2f6fed] focus:outline-none"
                >
                  <option value={10}>10 Qs per batch (safest)</option>
                  <option value={15}>15 Qs per batch</option>
                  <option value={20}>20 Qs per batch (recommended)</option>
                  <option value={25}>25 Qs per batch (faster)</option>
                </select>
              </div>
            </div>
          </section>

          <hr className="border-slate-100" />

          {/* Backup & Restore */}
          <section className="space-y-2.5">
            <h3 className="text-[13.5px] font-bold text-slate-900">
              Backup & Restore (All Papers, Saved & Mistakes)
            </h3>
            <p className="text-[12px] text-slate-500">
              Export a JSON snapshot to move your question library between laptop
              and phone. API keys are excluded from backups for safety.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onExportBackup()}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-1.5 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" /> Export Backup JSON
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onImportBackup(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-1.5 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-4 w-4" /> Restore Backup
              </button>
            </div>
          </section>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-slate-200 px-4 py-2 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#2f6fed] px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-[#245cd1]"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
