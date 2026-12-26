import { BookOpenCheck, Moon, Sparkles, Sun } from 'lucide-react';
import { HealthInfo } from '../types/notes';

interface HeaderProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  health: HealthInfo | null;
}

export function Header({ darkMode, onToggleDarkMode, health }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/80">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-teal-500 text-white shadow-md shadow-blue-600/25">
            <BookOpenCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                Smart Video Notes AI
              </span>
              <span className="hidden items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 ring-1 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800 sm:inline-flex">
                <Sparkles className="h-3 w-3" /> Study Book PDF
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              YouTube Lectures &rarr; Colorful, Grounded A4 Educational Books
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {health && (
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 md:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  health.aiConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span>
                AI: {health.aiProvider ? health.aiProvider.toUpperCase() : 'Key Needed'}
              </span>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  health.pdfRendererReady ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              <span>PDF Engine: {health.pdfRendererReady ? 'Ready' : 'Missing'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label="Toggle color mode"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
