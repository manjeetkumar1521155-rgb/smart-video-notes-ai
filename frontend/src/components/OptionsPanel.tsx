import { Code2, Clock, GitBranch, HelpCircle, Languages, Palette, Sliders } from 'lucide-react';
import { PDF_THEME_OPTIONS } from '../constants/themes';
import { DetailLevel, GenerationOptions, OutputLanguage } from '../types/notes';

interface OptionsPanelProps {
  options: GenerationOptions;
  onChange: (next: GenerationOptions) => void;
  disabled?: boolean;
}

const LANGUAGES: Array<{ value: OutputLanguage; label: string; sub: string }> = [
  { value: 'English', label: 'English', sub: 'Academic English' },
  { value: 'Hindi', label: 'Hindi (हिन्दी)', sub: 'Devanagari Unicode' },
  { value: 'Hinglish', label: 'Hinglish', sub: 'Roman Hindi + Tech' },
];

const DETAILS: Array<{ value: DetailLevel; label: string; sub: string }> = [
  { value: 'detailed', label: 'Detailed Notes', sub: 'Full textbook depth (Default)' },
  { value: 'revision', label: 'Revision Notes', sub: 'Crisp exam-ready sheet' },
];

export function OptionsPanel({ options, onChange, disabled }: OptionsPanelProps) {
  const toggleField = (
    field: 'includeDiagrams' | 'includeCode' | 'includeTimestamps' | 'includeQA'
  ) => {
    onChange({ ...options, [field]: !options[field] });
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-lg shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/90 sm:p-6">
      <div className="mb-4 flex items-center gap-2">
        <Sliders className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
          Study Book Customization Options
        </h3>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Output Language */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <Languages className="h-3.5 w-3.5 text-indigo-500" />
            Output Language
          </div>
          <div className="grid grid-cols-3 gap-2">
            {LANGUAGES.map((lang) => {
              const active = options.language === lang.value;
              return (
                <button
                  key={lang.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ ...options, language: lang.value })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    active
                      ? 'border-blue-600 bg-blue-50/90 text-blue-900 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-100'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-bold">{lang.label}</div>
                  <div className="mt-0.5 text-[10px] opacity-75">{lang.sub}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes Detail Level */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Notes Depth &amp; Mode
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DETAILS.map((det) => {
              const active = options.detailLevel === det.value;
              return (
                <button
                  key={det.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ ...options, detailLevel: det.value })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    active
                      ? 'border-indigo-600 bg-indigo-50/90 text-indigo-900 ring-2 ring-indigo-500/20 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-100'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-bold">{det.label}</div>
                  <div className="mt-0.5 text-[10px] opacity-75">{det.sub}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* PDF Color Theme */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <Palette className="h-3.5 w-3.5 text-rose-500" />
            PDF Color Theme
          </div>
          <div className="grid grid-cols-2 gap-2">
            {PDF_THEME_OPTIONS.map((t) => {
              const active = options.themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ ...options, themeId: t.id })}
                  className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                    active
                      ? 'border-slate-900 bg-white shadow-sm ring-2 ring-blue-500/25 dark:border-white dark:bg-slate-800'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="h-6 w-6 shrink-0 rounded-lg shadow-xs"
                    style={{ background: t.gradient }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                      {t.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Feature Toggles */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800 sm:grid-cols-4">
        <button
          type="button"
          disabled={disabled}
          onClick={() => toggleField('includeDiagrams')}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            options.includeDiagrams
              ? 'border-teal-500/50 bg-teal-50 text-teal-800 dark:bg-teal-950/50 dark:text-teal-200'
              : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
          }`}
        >
          <GitBranch className="h-3.5 w-3.5" />
          Include Diagrams
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => toggleField('includeCode')}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            options.includeCode
              ? 'border-violet-500/50 bg-violet-50 text-violet-800 dark:bg-violet-950/50 dark:text-violet-200'
              : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          Include Code Blocks
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => toggleField('includeTimestamps')}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            options.includeTimestamps
              ? 'border-blue-500/50 bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200'
              : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          Include Timestamps
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => toggleField('includeQA')}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            options.includeQA
              ? 'border-amber-500/50 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
              : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
          }`}
        >
          <HelpCircle className="h-3.5 w-3.5" />
          Include Q&amp;A
        </button>
      </div>
    </div>
  );
}
