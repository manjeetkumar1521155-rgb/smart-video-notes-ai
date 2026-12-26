import { useEffect, useRef, useState } from 'react';
import { AlertCircle, BookMarked, KeyRound, Layers, Sparkles } from 'lucide-react';
import {
  fetchHealth,
  inspectVideo,
  renderHtmlPreviewFromDocument,
  renderPdfFromDocument,
  startGenerationJob,
  subscribeToJobProgress,
} from './api/client';
import { Header } from './components/Header';
import { NotesWorkspace } from './components/NotesWorkspace';
import { OptionsPanel } from './components/OptionsPanel';
import { ProgressStepper } from './components/ProgressStepper';
import { UrlInputCard } from './components/UrlInputCard';
import { VideoPreviewCard } from './components/VideoPreviewCard';
import {
  GenerationOptions,
  HealthInfo,
  JobProgressEvent,
  LayoutValidationReport,
  StudyBookDocument,
  VideoMetadata,
} from './types/notes';

const DEFAULT_OPTIONS: GenerationOptions = {
  language: 'English',
  detailLevel: 'detailed',
  themeId: 'ocean-indigo',
  includeDiagrams: true,
  includeCode: true,
  includeTimestamps: true,
  includeQA: true,
};

export function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('svnai_dark') === '1';
  });
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [url, setUrl] = useState('');
  const [options, setOptions] = useState<GenerationOptions>(DEFAULT_OPTIONS);

  const [videoMeta, setVideoMeta] = useState<VideoMetadata | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressEvent, setProgressEvent] = useState<JobProgressEvent | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [studyDoc, setStudyDoc] = useState<StudyBookDocument | null>(null);
  const [layoutValidation, setLayoutValidation] = useState<LayoutValidationReport | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [htmlPreview, setHtmlPreview] = useState<string | null>(null);
  const [isRenderingPdf, setIsRenderingPdf] = useState(false);

  const unsubscribeRef = useRef<(() => void) | null>(null);
  const pdfBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('svnai_dark', darkMode ? '1' : '0');
  }, [darkMode]);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));

    return () => {
      unsubscribeRef.current?.();
      if (pdfBlobUrlRef.current) URL.revokeObjectURL(pdfBlobUrlRef.current);
    };
  }, []);

  const replacePdfBlobUrl = (blob: Blob) => {
    if (pdfBlobUrlRef.current) {
      URL.revokeObjectURL(pdfBlobUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(blob);
    pdfBlobUrlRef.current = nextUrl;
    setPdfBlobUrl(nextUrl);
  };

  const refreshRenderedOutputs = async (
    doc: StudyBookDocument,
    opts: GenerationOptions
  ) => {
    setIsRenderingPdf(true);
    try {
      const [{ blob, validation }, html] = await Promise.all([
        renderPdfFromDocument(doc, opts),
        renderHtmlPreviewFromDocument(doc, opts),
      ]);
      replacePdfBlobUrl(blob);
      setHtmlPreview(html);
      if (validation) setLayoutValidation(validation);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to render updated PDF.');
    } finally {
      setIsRenderingPdf(false);
    }
  };

  const handleInspect = async () => {
    if (!url.trim()) return;
    setErrorMsg(null);
    setIsInspecting(true);
    try {
      const meta = await inspectVideo(url.trim());
      setVideoMeta(meta);
    } catch (err) {
      setVideoMeta(null);
      setErrorMsg(err instanceof Error ? err.message : 'Could not inspect video.');
    } finally {
      setIsInspecting(false);
    }
  };

  const handleClear = () => {
    unsubscribeRef.current?.();
    setUrl('');
    setVideoMeta(null);
    setErrorMsg(null);
    setProgressEvent(null);
    setStudyDoc(null);
    setHtmlPreview(null);
    setLayoutValidation(null);
    if (pdfBlobUrlRef.current) {
      URL.revokeObjectURL(pdfBlobUrlRef.current);
      pdfBlobUrlRef.current = null;
    }
    setPdfBlobUrl(null);
  };

  const handleGenerate = async () => {
    if (!url.trim()) return;
    setErrorMsg(null);
    setIsGenerating(true);
    setStudyDoc(null);
    setProgressEvent({
      jobId: 'pending',
      step: 1,
      totalSteps: 10,
      stage: 'starting',
      message: 'Initializing study book generation pipeline...',
      percent: 3,
      status: 'running',
    });

    try {
      // Ensure video preview is populated if user clicked Generate directly
      if (!videoMeta || videoMeta.url !== url.trim()) {
        try {
          const meta = await inspectVideo(url.trim());
          setVideoMeta(meta);
          if (!meta.hasCaptions) {
            throw new Error(
              'No captions or transcripts are available for this YouTube video. Smart Video Notes AI never fabricates fake notes when source transcripts are unavailable.'
            );
          }
        } catch (err) {
          throw err;
        }
      }

      const jobId = await startGenerationJob(url.trim(), options);

      unsubscribeRef.current?.();
      unsubscribeRef.current = subscribeToJobProgress(
        jobId,
        async (event) => {
          setProgressEvent(event);
          if (event.status === 'error') {
            setIsGenerating(false);
            setErrorMsg(event.error?.message || event.message);
          } else if (event.status === 'completed' && event.result) {
            const generatedDoc = event.result.document;
            setStudyDoc(generatedDoc);
            setLayoutValidation(event.result.layoutValidation);
            setIsGenerating(false);

            // Load HTML preview & pre-rendered PDF blob in parallel
            try {
              const [pdfRes, htmlRes] = await Promise.all([
                fetch(`/api/jobs/${encodeURIComponent(jobId)}/pdf`),
                renderHtmlPreviewFromDocument(generatedDoc, options),
              ]);
              if (pdfRes.ok) {
                const blob = await pdfRes.blob();
                replacePdfBlobUrl(blob);
              }
              setHtmlPreview(htmlRes);
            } catch {
              await refreshRenderedOutputs(generatedDoc, options);
            }
          }
        },
        (streamErr) => {
          setIsGenerating(false);
          setErrorMsg(streamErr);
        }
      );
    } catch (err) {
      setIsGenerating(false);
      setProgressEvent(null);
      setErrorMsg(err instanceof Error ? err.message : 'Generation failed.');
    }
  };

  const handleOptionsChange = (next: GenerationOptions) => {
    setOptions(next);
    // If study book already generated and only theme/display toggles changed, re-render PDF immediately without AI regeneration
    if (
      studyDoc &&
      next.language === studyDoc.options.language &&
      next.detailLevel === studyDoc.options.detailLevel
    ) {
      void refreshRenderedOutputs(studyDoc, next);
    }
  };

  const handleDownloadPdf = () => {
    if (!pdfBlobUrl || !studyDoc) return;
    const slug =
      studyDoc.bookTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'smart-video-notes';
    const a = document.createElement('a');
    a.href = pdfBlobUrl;
    a.download = `${slug}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const canGenerate =
    Boolean(url.trim()) && (videoMeta === null || videoMeta.hasCaptions);

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        darkMode ? 'mesh-bg-dark text-slate-100' : 'mesh-bg-light text-slate-900'
      }`}
    >
      <Header
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        health={health}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Hero */}
        <section className="text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/80 px-3.5 py-1 text-xs font-bold text-blue-700 shadow-xs backdrop-blur dark:border-blue-800 dark:bg-slate-900/80 dark:text-blue-300">
            <Sparkles className="h-3.5 w-3.5" />
            AI-Powered YouTube Lecture &rarr; Printable Colorful Study Book
          </div>
          <h1 className="mx-auto mt-3 max-w-3xl text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl">
            Turn Any YouTube Video into a{' '}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-teal-500 bg-clip-text text-transparent">
              Structured Educational PDF
            </span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-300 sm:text-base">
            Generates chapter-wise explanations, highlighted code blocks, vector diagrams, formulas, comparison tables, Q&amp;A, and revision sheets in English, Hindi, or Hinglish.
          </p>
        </section>

        {/* Server API Key Warning if not configured */}
        {health && !health.aiConfigured && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 p-4 text-sm text-amber-950 shadow-sm dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <div className="font-bold">AI API Key Required on Backend Server</div>
              <p className="mt-0.5 text-xs leading-relaxed">
                Video inspection works right away, but AI note generation requires{' '}
                <code className="rounded bg-amber-200/70 px-1.5 py-0.5 font-mono dark:bg-amber-900">
                  GEMINI_API_KEY
                </code>{' '}
                or{' '}
                <code className="rounded bg-amber-200/70 px-1.5 py-0.5 font-mono dark:bg-amber-900">
                  OPENAI_API_KEY
                </code>{' '}
                in your server <code className="font-mono">.env</code> file (see{' '}
                <code className="font-mono">.env.example</code>). Keys stay strictly on the server.
              </p>
            </div>
          </div>
        )}

        {/* URL Input */}
        <UrlInputCard
          url={url}
          onUrlChange={(val) => {
            setUrl(val);
            setErrorMsg(null);
          }}
          onInspect={handleInspect}
          onGenerate={handleGenerate}
          onClear={handleClear}
          isInspecting={isInspecting}
          isGenerating={isGenerating}
          canGenerate={canGenerate}
        />

        {/* Error Alert */}
        {errorMsg && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50/95 p-4 text-sm text-rose-900 shadow-sm dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <div className="font-bold">Unable to Process Request</div>
              <p className="mt-0.5 text-xs leading-relaxed">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Video Preview */}
        {videoMeta && <VideoPreviewCard video={videoMeta} />}

        {/* Customization Options */}
        <OptionsPanel
          options={options}
          onChange={handleOptionsChange}
          disabled={isGenerating}
        />

        {/* Real-time 10-step Progress */}
        {isGenerating && progressEvent && <ProgressStepper event={progressEvent} />}

        {/* Generated Study Book Workspace */}
        {studyDoc && !isGenerating && (
          <NotesWorkspace
            document={studyDoc}
            options={options}
            pdfBlobUrl={pdfBlobUrl}
            htmlPreview={htmlPreview}
            layoutValidation={layoutValidation}
            isRenderingPdf={isRenderingPdf}
            onDocumentChange={(nextDoc) => setStudyDoc(nextDoc)}
            onOptionsChangeWithoutRegen={handleOptionsChange}
            onApplyEditsAndRefreshPdf={() => refreshRenderedOutputs(studyDoc, options)}
            onDownloadPdf={handleDownloadPdf}
            onRegenerateNotes={handleGenerate}
          />
        )}

        {/* Feature Highlights when idle */}
        {!studyDoc && !isGenerating && (
          <section className="grid gap-4 pt-2 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                <BookMarked className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Textbook-Grade Colorful Design
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Cover page, Table of Contents, blue definition cards, yellow key points, green worked examples, red common mistake boxes, and syntax-highlighted code.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                <Layers className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Long-Video Chunking &amp; Vector Diagrams
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Processes multi-hour lectures chronologically without skipping sections, and generates crisp non-overlapping SVG flowcharts &amp; architecture diagrams.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                <Sparkles className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Zero-Hallucination &amp; Live Editing
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Never invents fake notes when captions are missing. Edit any section and switch PDF themes instantaneously before downloading your validated A4 PDF.
              </p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
