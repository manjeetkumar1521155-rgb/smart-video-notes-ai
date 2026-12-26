import { useState } from 'react';
import { BookOpen, Edit3, ShieldCheck } from 'lucide-react';
import {
  GenerationOptions,
  LayoutValidationReport,
  StudyBookDocument,
} from '../types/notes';
import { PdfPreviewPane } from './PdfPreviewPane';
import { StructuredEditor } from './StructuredEditor';

interface NotesWorkspaceProps {
  document: StudyBookDocument;
  options: GenerationOptions;
  pdfBlobUrl: string | null;
  htmlPreview: string | null;
  layoutValidation: LayoutValidationReport | null;
  isRenderingPdf: boolean;
  onDocumentChange: (doc: StudyBookDocument) => void;
  onOptionsChangeWithoutRegen: (next: GenerationOptions) => void;
  onApplyEditsAndRefreshPdf: () => void;
  onDownloadPdf: () => void;
  onRegenerateNotes: () => void;
}

export function NotesWorkspace({
  document,
  options,
  pdfBlobUrl,
  htmlPreview,
  layoutValidation,
  isRenderingPdf,
  onDocumentChange,
  onOptionsChangeWithoutRegen,
  onApplyEditsAndRefreshPdf,
  onDownloadPdf,
  onRegenerateNotes,
}: NotesWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'editor' | 'coverage'>('preview');

  return (
    <div className="space-y-4">
      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/90 p-2 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={() => setActiveTab('preview')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            activeTab === 'preview'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          PDF &amp; Book Preview
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            activeTab === 'editor'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Edit3 className="h-4 w-4" />
          Edit Notes Before Export
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('coverage')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            activeTab === 'coverage'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Transcript Coverage Report
        </button>
      </div>

      {activeTab === 'preview' && (
        <PdfPreviewPane
          options={options}
          onOptionsChangeWithoutRegen={onOptionsChangeWithoutRegen}
          pdfBlobUrl={pdfBlobUrl}
          htmlPreview={htmlPreview}
          layoutValidation={layoutValidation}
          isRenderingPdf={isRenderingPdf}
          onDownloadPdf={onDownloadPdf}
          onRegenerateNotes={onRegenerateNotes}
        />
      )}

      {activeTab === 'editor' && (
        <StructuredEditor
          document={document}
          themeId={options.themeId}
          onChange={onDocumentChange}
          onApplyAndRefreshPdf={() => {
            onApplyEditsAndRefreshPdf();
            setActiveTab('preview');
          }}
          isRenderingPdf={isRenderingPdf}
        />
      )}

      {activeTab === 'coverage' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Transcript Coverage &amp; Source Integrity
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Smart Video Notes AI verifies every generated chapter against the retrieved YouTube transcript chunks and transparently discloses visual access scope.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-[11px] font-bold uppercase text-slate-500">Time Covered</div>
              <div className="mt-1 font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                {document.coverage.coveredTimeRange}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-[11px] font-bold uppercase text-slate-500">Chunks Processed</div>
              <div className="mt-1 text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                {document.coverage.chunksCovered} / {document.coverage.totalChunksProcessed} Chunks
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-[11px] font-bold uppercase text-slate-500">Caption Source</div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {document.coverage.transcriptLanguage}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-[11px] font-bold uppercase text-slate-500">Segments</div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {document.coverage.totalTranscriptSegments} Timestamped Lines
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/30">
            <div className="text-xs font-extrabold uppercase text-amber-900 dark:text-amber-300">
              Source &amp; Visual Material Notes
            </div>
            <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
              {document.coverage.visualNotes}
            </p>
            {document.coverage.warnings.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-800 dark:text-amber-200">
                {document.coverage.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
