import { useState } from 'react';
import {
  Check,
  Copy,
  FileJson,
  Menu,
  Play,
  Settings,
  Sparkles,
  Upload,
} from 'lucide-react';
import { COMMAND_TEMPLATES, type CommandTemplate } from '../data/commands';

interface CommandsViewProps {
  onCopyPrompt: (text: string, label: string) => void;
  onRunCommand: (cmd: CommandTemplate) => void;
  onImportRawJson: (raw: string) => Promise<void>;
  onOpenMobileMenu: () => void;
  onOpenSettings: () => void;
}

export function CommandsView({
  onCopyPrompt,
  onRunCommand,
  onImportRawJson,
  onOpenMobileMenu,
  onOpenSettings,
}: CommandsViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [jsonText, setJsonText] = useState('');
  const [importing, setImporting] = useState(false);

  const handleCopy = (cmd: CommandTemplate) => {
    onCopyPrompt(cmd.promptTemplate, cmd.command);
    setCopiedId(cmd.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jsonText.trim()) return;
    setImporting(true);
    try {
      await onImportRawJson(jsonText);
      setJsonText('');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-white">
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
        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-full p-2 text-slate-700 hover:bg-slate-100"
          aria-label="Settings"
        >
          <Settings className="h-[21px] w-[21px] stroke-[1.8]" />
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col px-5 pb-12 sm:px-8 lg:px-12">
        <div className="mb-6">
          <h1 className="text-[30px] font-bold tracking-tight text-slate-950">
            Commands
          </h1>
          <p className="mt-1 max-w-2xl text-[13.5px] text-slate-500">
            Attach reference material with any command below — either directly inside
            this app (via Gemini API or Jio AI Pro Gemini App) or in chat. Files saved
            to{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[12px] text-slate-700">
              src/data/papers/*.json
            </code>{' '}
            auto-appear on the homepage.
          </p>
        </div>

        {/* Command Cards */}
        <div className="grid gap-4 md:grid-cols-2">
          {COMMAND_TEMPLATES.map((cmd) => (
            <article
              key={cmd.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[13px] font-bold text-[#2f6fed]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {cmd.command}
                  </code>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {cmd.questionCount} Qs · {cmd.recommendedFor}
                  </span>
                </div>
                <h2 className="mt-3 text-[16px] font-bold text-slate-900">
                  {cmd.title}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
                  {cmd.description}
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => onRunCommand(cmd)}
                  className="flex items-center gap-1.5 rounded-full bg-[#2f6fed] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#245cd1]"
                >
                  <Play className="h-3.5 w-3.5 fill-white" /> Use with Material
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(cmd)}
                  className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedId === cmd.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Prompt
                    </>
                  )}
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Paste JSON Importer */}
        <section className="mt-8 rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[16px] font-bold text-slate-900">
            <FileJson className="h-5 w-5 text-[#2f6fed]" />
            Quick Import Paper JSON
          </div>
          <p className="mt-1 text-[13px] text-slate-600">
            Paste JSON generated from Gemini App (Jio AI Pro) or chat below to validate
            and turn it directly into a Notebook on your homepage.
          </p>
          <form onSubmit={handleImportSubmit} className="mt-4 space-y-3">
            <textarea
              rows={6}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder='Paste JSON here: { "title": "GFR 2017 Revision", "questions": [ ... ] }'
              className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#2f6fed] focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={importing || !jsonText.trim()}
                className="flex items-center gap-1.5 rounded-full bg-slate-900 px-5 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Upload className="h-4 w-4" />
                {importing ? 'Validating...' : 'Validate & Create Notebook'}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
