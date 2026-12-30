import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings } from '../types/schema';
import type { MongoHealth } from '../db/mongoSync';
import {
  listAvailableGeminiModels,
  type GeminiModelInfo,
} from '../services/gemini';

interface SettingsModalProps {
  settings: AppSettings;
  mongoHealth: MongoHealth;
  onSyncMongo: () => Promise<{ ok: boolean; message: string }>;
  onSave: (updated: AppSettings) => void;
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  mongoHealth,
  onSyncMongo,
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
  const [syncingMongo, setSyncingMongo] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleVerifyKey = async () => {
    setKeyStatus(null);
    if (!geminiApiKey.trim()) {
      setKeyStatus({ ok: false, message: 'Enter an API key first.' });
      return;
    }
    setLoadingModels(true);
    try {
      const list = await listAvailableGeminiModels(geminiApiKey);
      setModels(list);
      if (list.length > 0 && !list.some((m) => m.name === geminiModel)) {
        setGeminiModel(list[0].name);
      }
      setKeyStatus({ ok: true, message: `Verified (${list.length} models).` });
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
      updatedAt: Date.now(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-[18px] font-bold text-slate-950">
            Settings &amp; API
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
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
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

          <hr className="border-slate-100" />

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-slate-900">
                <KeyRound className="h-4 w-4 text-[#2f6fed]" />
                Gemini API Key
              </h3>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2f6fed] hover:underline"
              >
                Get Key <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder="Paste API key..."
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
                className={`flex items-center gap-1 text-[12px] ${
                  keyStatus.ok ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {keyStatus.ok && <CheckCircle2 className="h-3.5 w-3.5" />}
                {keyStatus.message}
              </p>
            )}
            <p className="text-[11.5px] text-slate-500">
              Synced with MongoDB. Tries Pro first, then falls back to standard mode automatically.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-slate-600">
                  Model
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
                  Batch Size
                </label>
                <select
                  value={defaultBatchSize}
                  onChange={(e) => setDefaultBatchSize(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] focus:border-[#2f6fed] focus:outline-none"
                >
                  <option value={10}>10 Qs</option>
                  <option value={15}>15 Qs</option>
                  <option value={20}>20 Qs</option>
                  <option value={25}>25 Qs</option>
                </select>
              </div>
            </div>
          </section>

          <hr className="border-slate-100" />

          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-slate-900">
                <Database className="h-4 w-4 text-[#2f6fed]" />
                MongoDB Sync
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  mongoHealth.connected
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    mongoHealth.connected ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                {mongoHealth.connected ? 'Connected' : 'Local Only'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] text-slate-500">
                {mongoHealth.connected
                  ? `Database: ${mongoHealth.dbName || 'prepnotes'}`
                  : mongoHealth.reason || 'Set MONGODB_URI in .env to enable sync.'}
              </span>
              <button
                type="button"
                disabled={syncingMongo}
                onClick={async () => {
                  setSyncingMongo(true);
                  setSyncMsg(null);
                  try {
                    const res = await onSyncMongo();
                    setSyncMsg(res);
                  } finally {
                    setSyncingMongo(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {syncingMongo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Sync Now
              </button>
            </div>
            {syncMsg && (
              <p
                className={`text-[12px] ${
                  syncMsg.ok ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {syncMsg.message}
              </p>
            )}
          </section>

          <hr className="border-slate-100" />

          <section className="space-y-2">
            <h3 className="text-[13.5px] font-bold text-slate-900">Backup</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onExportBackup()}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-1.5 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" /> Export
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
                <Upload className="h-4 w-4" /> Restore
              </button>
            </div>
          </section>

          <div className="flex justify-end gap-2.5 pt-1">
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
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
