import crypto from 'node:crypto';
import express, { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { config, detectConfiguredAiProvider, PDF_THEMES } from '../config.js';
import {
  GenerateNotesRequestSchema,
  GenerationOptionsSchema,
  InspectVideoRequestSchema,
  JobProgressEvent,
  RenderPdfRequestSchema,
  StudyBookDocument,
} from '../types/notes.js';
import {
  fetchThumbnailAsBase64,
  fetchYouTubeTranscript,
  inspectYouTubeVideo,
  VideoProcessingError,
} from '../services/youtubeService.js';
import { chunkTranscript } from '../services/chunkingService.js';
import { AiServiceError, generateStructuredStudyBook } from '../services/aiService.js';
import { detectBrowserExecutable, renderStudyBookPdf } from '../services/pdfService.js';
import { buildStudyBookHtml } from '../services/pdfTemplate.js';
import { renderDiagramToSvg } from '../services/diagramRenderer.js';

interface StoredJob {
  latestEvent: JobProgressEvent;
  listeners: Set<Response>;
  pdfBuffer?: Buffer;
  createdAt: number;
}

const jobs = new Map<string, StoredJob>();

// Periodic cleanup of jobs older than 1 hour
setInterval(() => {
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const [id, job] of jobs.entries()) {
    if (job.createdAt < cutoff) {
      jobs.delete(id);
    }
  }
}, 10 * 60 * 1000).unref();

function emitJobEvent(jobId: string, event: JobProgressEvent) {
  const job = jobs.get(jobId);
  if (!job) return;
  job.latestEvent = event;
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of job.listeners) {
    res.write(payload);
    if (event.status === 'completed' || event.status === 'error') {
      res.end();
    }
  }
  if (event.status === 'completed' || event.status === 'error') {
    job.listeners.clear();
  }
}

export function createApiRouter() {
  const router = express.Router();

  const inspectLimiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMaxInspect,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many video inspection requests. Please wait a few minutes.' },
  });

  const generateLimiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMaxGenerate,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Rate limit reached for PDF generation. Please try again later.' },
  });

  router.get('/health', (_req: Request, res: Response) => {
    const aiProvider = detectConfiguredAiProvider();
    const browserPath = detectBrowserExecutable();
    res.json({
      status: 'ok',
      aiProvider,
      aiConfigured: aiProvider !== null,
      pdfRendererReady: browserPath !== null,
      themes: Object.values(PDF_THEMES).map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        primary: t.primary,
        secondary: t.secondary,
        accent: t.accent,
        coverGradient: t.coverGradient,
      })),
      limits: {
        maxVideoDurationSeconds: config.maxVideoDurationSeconds,
      },
    });
  });

  router.post('/video/inspect', inspectLimiter, async (req: Request, res: Response) => {
    const parsed = InspectVideoRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: parsed.error.issues[0]?.message || 'Invalid YouTube URL payload.',
      });
      return;
    }

    try {
      const metadata = await inspectYouTubeVideo(parsed.data.url);
      res.json({ metadata });
    } catch (err) {
      if (err instanceof VideoProcessingError) {
        res.status(err.statusCode).json({
          code: err.code,
          message: err.message,
          details: err.details,
        });
        return;
      }
      res.status(500).json({
        code: 'INSPECT_FAILED',
        message: 'Failed to inspect YouTube video. Please verify the URL and network connection.',
      });
    }
  });

  router.post('/notes/generate', generateLimiter, async (req: Request, res: Response) => {
    const parsed = GenerateNotesRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: parsed.error.issues[0]?.message || 'Invalid generation request.',
      });
      return;
    }

    if (!detectConfiguredAiProvider()) {
      res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        message:
          'No AI provider API key is configured on the server. Add GEMINI_API_KEY or OPENAI_API_KEY in .env and restart the backend.',
      });
      return;
    }

    const jobId = crypto.randomUUID();
    const initialEvent: JobProgressEvent = {
      jobId,
      step: 1,
      totalSteps: 10,
      stage: 'validating',
      message: 'Validating YouTube URL and checking video access...',
      percent: 5,
      status: 'running',
    };

    jobs.set(jobId, {
      latestEvent: initialEvent,
      listeners: new Set(),
      createdAt: Date.now(),
    });

    res.status(202).json({ jobId });

    // Execute full 10-step workflow asynchronously
    void (async () => {
      const { url, options } = parsed.data;
      try {
        emitJobEvent(jobId, {
          jobId,
          step: 2,
          totalSteps: 10,
          stage: 'metadata',
          message: 'Fetching video metadata and available caption tracks...',
          percent: 12,
          status: 'running',
        });

        const metadata = await inspectYouTubeVideo(url);

        emitJobEvent(jobId, {
          jobId,
          step: 3,
          totalSteps: 10,
          stage: 'transcript',
          message: `Retrieving verified transcript (${metadata.captionTracks.length} track(s) found)...`,
          percent: 22,
          status: 'running',
        });

        const transcript = await fetchYouTubeTranscript(metadata, options.language);
        const thumbnailInline =
          detectConfiguredAiProvider() === 'gemini'
            ? await fetchThumbnailAsBase64(metadata.thumbnailUrl)
            : null;

        emitJobEvent(jobId, {
          jobId,
          step: 4,
          totalSteps: 10,
          stage: 'chunking',
          message: `Organizing ${transcript.fullWordCount} words across ${transcript.segments.length} timestamped segments...`,
          percent: 28,
          status: 'running',
        });

        const chunks = chunkTranscript(transcript);

        const document = await generateStructuredStudyBook({
          metadata,
          transcript,
          chunks,
          options,
          thumbnailInline,
          onProgress: (stage, message, percent) => {
            const stepNum = stage === 'visual' ? 4 : stage === 'ai_chunks' ? 5 : 6;
            emitJobEvent(jobId, {
              jobId,
              step: stepNum,
              totalSteps: 10,
              stage,
              message,
              percent,
              status: 'running',
            });
          },
        });

        emitJobEvent(jobId, {
          jobId,
          step: 7,
          totalSteps: 10,
          stage: 'design',
          message: 'Applying colorful A4 educational book design & SVG diagrams...',
          percent: 86,
          status: 'running',
        });

        emitJobEvent(jobId, {
          jobId,
          step: 8,
          totalSteps: 10,
          stage: 'pdf_validation',
          message: 'Rendering PDF and validating typography, pagination & layout...',
          percent: 93,
          status: 'running',
        });

        const { pdfBuffer, validation } = await renderStudyBookPdf(document, options);
        const job = jobs.get(jobId);
        if (job) {
          job.pdfBuffer = pdfBuffer;
        }

        emitJobEvent(jobId, {
          jobId,
          step: 10,
          totalSteps: 10,
          stage: 'completed',
          message: `Study book ready! (${validation.pageCount} A4 pages, layout verified)`,
          percent: 100,
          status: 'completed',
          result: {
            document,
            layoutValidation: validation,
          },
        });
      } catch (err) {
        const code =
          err instanceof VideoProcessingError || err instanceof AiServiceError
            ? err.code
            : 'GENERATION_FAILED';
        const message =
          err instanceof Error
            ? err.message
            : 'An unexpected error occurred during study book generation.';
        const details =
          err instanceof VideoProcessingError || err instanceof AiServiceError
            ? err.details
            : undefined;

        emitJobEvent(jobId, {
          jobId,
          step: 0,
          totalSteps: 10,
          stage: 'error',
          message,
          percent: 0,
          status: 'error',
          error: { code, message, details },
        });
      }
    })();
  });

  router.get('/jobs/:jobId/stream', (req: Request, res: Response) => {
    const jobId = String(req.params.jobId);
    const job = jobs.get(jobId);
    if (!job) {
      res.status(404).json({ code: 'JOB_NOT_FOUND', message: 'Generation job not found.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify(job.latestEvent)}\n\n`);
    if (job.latestEvent.status === 'completed' || job.latestEvent.status === 'error') {
      res.end();
      return;
    }

    job.listeners.add(res);
    req.on('close', () => {
      job.listeners.delete(res);
    });
  });

  router.get('/jobs/:jobId/pdf', (req: Request, res: Response) => {
    const jobId = String(req.params.jobId);
    const job = jobs.get(jobId);
    if (!job || !job.pdfBuffer) {
      res.status(404).json({ code: 'PDF_NOT_FOUND', message: 'Rendered PDF not found.' });
      return;
    }
    const isDownload = req.query.download === '1';
    const rawTitle = job.latestEvent.result?.document.bookTitle || 'smart-video-notes';
    const safeFile = rawTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'smart-video-notes';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeFile}.pdf"`
    );
    res.send(job.pdfBuffer);
  });

  router.post('/pdf/render', async (req: Request, res: Response) => {
    const parsed = RenderPdfRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Invalid document payload for PDF rendering.',
      });
      return;
    }

    try {
      const doc = parsed.data.document as StudyBookDocument;
      const overrideOptions = parsed.data.options
        ? GenerationOptionsSchema.partial().parse(parsed.data.options)
        : undefined;

      if (parsed.data.mode === 'html') {
        const html = buildStudyBookHtml(doc, overrideOptions, true);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
        return;
      }

      const { pdfBuffer, validation } = await renderStudyBookPdf(doc, overrideOptions);
      const safeFile =
        (doc.bookTitle || 'smart-video-notes')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 60) || 'smart-video-notes';

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${safeFile}.pdf"`);
      res.setHeader('X-Layout-Validation', JSON.stringify(validation));
      res.send(pdfBuffer);
    } catch (err) {
      res.status(500).json({
        code: 'PDF_RENDER_FAILED',
        message: err instanceof Error ? err.message : 'Failed to render PDF.',
      });
    }
  });

  router.post('/diagrams/svg', (req: Request, res: Response) => {
    const { spec, themeId } = req.body || {};
    if (!spec || !Array.isArray(spec.nodes)) {
      res.status(400).json({ error: 'Invalid diagram spec' });
      return;
    }
    const theme = PDF_THEMES[themeId as keyof typeof PDF_THEMES] || PDF_THEMES['ocean-indigo'];
    const svg = renderDiagramToSvg(spec, theme);
    res.json({ svg });
  });

  return router;
}
