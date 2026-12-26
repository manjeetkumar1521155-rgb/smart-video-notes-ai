import { CheckCircle2, Loader2 } from 'lucide-react';
import { JobProgressEvent } from '../types/notes';

interface ProgressStepperProps {
  event: JobProgressEvent;
}

const STEP_LABELS = [
  'Validate YouTube URL',
  'Inspect Video Details',
  'Retrieve Source Captions',
  'Chunk & Sequence Timeline',
  'Generate Structured Notes',
  'Build Diagrams & Tables',
  'Apply Colorful Book Theme',
  'Validate A4 PDF Layout',
  'Prepare Interactive Preview',
  'Ready for PDF Download',
];

export function ProgressStepper({ event }: ProgressStepperProps) {
  return (
    <div className="rounded-2xl border border-blue-200/80 bg-white/95 p-5 shadow-xl shadow-blue-900/5 backdrop-blur-xl dark:border-blue-900/60 dark:bg-slate-900/95 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Building Your Educational Study Book...
            </h3>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {event.message}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-blue-100 px-3 py-1 font-mono text-xs font-extrabold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
          {event.percent}%
        </span>
      </div>

      {/* Animated Progress Bar */}
      <div className="relative mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className="relative h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-teal-500 transition-all duration-500"
          style={{ width: `${Math.max(4, event.percent)}%` }}
        >
          <div className="animate-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
        </div>
      </div>

      {/* 10-step checklist */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {STEP_LABELS.map((label, idx) => {
          const stepNum = idx + 1;
          const isDone = event.step > stepNum || event.status === 'completed';
          const isCurrent = event.step === stepNum && event.status === 'running';
          return (
            <div
              key={label}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                isDone
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : isCurrent
                    ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200'
                    : 'border-slate-200/70 bg-slate-50/70 text-slate-400 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-500'
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : isCurrent ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
              ) : (
                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-current text-[9px]">
                  {stepNum}
                </span>
              )}
              <span className="truncate">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
