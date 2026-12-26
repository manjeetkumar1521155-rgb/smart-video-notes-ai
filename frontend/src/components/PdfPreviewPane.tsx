import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Layout,
  Loader2,
  Palette,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { PDF_THEME_OPTIONS } from '../constants/themes';
import {
  GenerationOptions,
  LayoutValidationReport,
  PdfThemeId,
} from '../types/notes';

interface PdfPreviewPaneProps {
  options: GenerationOptions;
  onOptionsChangeWithoutRegen: (next: GenerationOptions) => void;
  pdfBlobUrl: string | null;
  htmlPreview: string | null;
  layoutValidation: LayoutValidationReport | null;
  isRenderingPdf: boolean;
  onDownloadPdf: () => void;
  onRegenerateNotes: () => void;
}

export function PdfPreviewPane({
  options,
  onOptionsChangeWithoutRegen,
  pdfBlobUrl,
  htmlPreview,
  layoutValidation,
  isRenderingPdf,
  onDownloadPdf,
  onRegenerateNotes,
}: PdfPreviewPaneProps) {
  const [viewMode, setViewMode] = useState<'html' | 'pdf'>('html');

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-4">
      {/* Action & Instant Theme Switcher Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <Palette className="h-3.5 w-3.5 text-indigo-500" />
            Instant Theme:
          </span>
          {PDF_THEME_OPTIONS.map((t) => {
            const active = options.themeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={isRenderingPdf}
                onClick={() =>
                  onOptionsChangeWithoutRegen({ ...options, themeId: t.id as PdfThemeId })
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ background: t.gradient }}
                />
                {t.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('html')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'html'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Layout className="h-3.5 w-3.5" />
              Study Book View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pdf')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'pdf'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              A4 PDF Viewer
            </button>
          </div>

          <button
            type="button"
            onClick={onRegenerateNotes}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate Notes
          </button>

          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={!pdfBlobUrl || isRenderingPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-110 disabled:opacity-50"
          >
            {isRenderingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download PDF
          </button>
        </div>
      </div>

      {/* Layout Validation Status Pill */}
      {layoutValidation && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            layoutValidation.passed
              ? 'border-emerald-200 bg-emerald-50/90 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-amber-200 bg-amber-50/90 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {layoutValidation.passed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-600" />
            )}
            <span>
              {layoutValidation.passed
                ? 'PDF Layout & Pagination Verified — Ready to Print/Download'
                : `Layout Warnings: ${[
                    ...layoutValidation.overflowIssues,
                    ...layoutValidation.brokenVisuals,
                  ].join('; ')}`}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span>{layoutValidation.pageCount} A4 Pages</span>
            <span>{formatBytes(layoutValidation.fileSizeBytes)}</span>
            <span>Searchable Unicode Text</span>
          </div>
        </div>
      )}

      {/* Preview Frame */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
        {isRenderingPdf && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/35 backdrop-blur-xs">
            <div className="flex items-center gap-2.5 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow-xl">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              Rendering updated A4 PDF...
            </div>
          </div>
        )}

        {viewMode === 'html' && htmlPreview ? (
          <iframe
            title="Study Book HTML Preview"
            srcDoc={htmlPreview}
            className="h-[780px] w-full bg-slate-100"
          />
        ) : pdfBlobUrl ? (
          <iframe
            title="Rendered PDF Preview"
            src={pdfBlobUrl}
            className="h-[780px] w-full bg-slate-200"
          />
        ) : (
          <div className="flex h-80 items-center justify-center text-sm text-slate-500">
            Preview will appear once rendering completes.
          </div>
        )}
      </div>
    </div>
  );
}
