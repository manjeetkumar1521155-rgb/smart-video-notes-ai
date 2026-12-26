import { ClipboardPaste, FileDown, Loader2, Search, X, Youtube } from 'lucide-react';

interface UrlInputCardProps {
  url: string;
  onUrlChange: (value: string) => void;
  onInspect: () => void;
  onGenerate: () => void;
  onClear: () => void;
  isInspecting: boolean;
  isGenerating: boolean;
  canGenerate: boolean;
}

export function UrlInputCard({
  url,
  onUrlChange,
  onInspect,
  onGenerate,
  onClear,
  isInspecting,
  isGenerating,
  canGenerate,
}: UrlInputCardProps) {
  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onUrlChange(text.trim());
      }
    } catch {
      // Clipboard permission denied — user can paste manually with Ctrl+V
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/90 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="youtube-url-input"
          className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100"
        >
          <Youtube className="h-4 w-4 text-rose-600" />
          Paste YouTube Video URL
        </label>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Supports English, Hindi &amp; Hinglish videos with captions
        </span>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="relative flex-1">
          <input
            id="youtube-url-input"
            type="url"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && url.trim() && !isInspecting && !isGenerating) {
                onInspect();
              }
            }}
            placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-3.5 pl-4 pr-24 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950/70 dark:text-white dark:placeholder-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-950"
          />

          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
            <button
              type="button"
              onClick={handlePaste}
              title="Paste from clipboard"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Paste</span>
            </button>
            {url && (
              <button
                type="button"
                onClick={onClear}
                title="Clear URL"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onInspect}
            disabled={!url.trim() || isInspecting || isGenerating}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            {isInspecting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Preview Video
          </button>

          <button
            type="button"
            onClick={onGenerate}
            disabled={!url.trim() || isGenerating || isInspecting || !canGenerate}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-teal-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            {isGenerating ? 'Generating...' : 'Generate PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
