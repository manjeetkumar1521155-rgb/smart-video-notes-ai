import {
  DiagramSpec,
  GenerationOptions,
  HealthInfo,
  JobProgressEvent,
  LayoutValidationReport,
  PdfThemeId,
  StudyBookDocument,
  VideoMetadata,
} from '../types/notes';

const API_BASE = '/api';

export async function fetchHealth(): Promise<HealthInfo> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error('Backend server is unreachable.');
  return res.json();
}

export async function inspectVideo(url: string): Promise<VideoMetadata> {
  const res = await fetch(`${API_BASE}/video/inspect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to inspect YouTube video.');
  }
  return data.metadata;
}

export async function startGenerationJob(
  url: string,
  options: GenerationOptions
): Promise<string> {
  const res = await fetch(`${API_BASE}/notes/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, options }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Could not start note generation.');
  }
  return data.jobId;
}

export function subscribeToJobProgress(
  jobId: string,
  onEvent: (event: JobProgressEvent) => void,
  onStreamError: (errMsg: string) => void
): () => void {
  const es = new EventSource(`${API_BASE}/jobs/${encodeURIComponent(jobId)}/stream`);

  es.onmessage = (msg) => {
    try {
      const parsed = JSON.parse(msg.data) as JobProgressEvent;
      onEvent(parsed);
      if (parsed.status === 'completed' || parsed.status === 'error') {
        es.close();
      }
    } catch {
      // Ignore malformed heartbeat
    }
  };

  es.onerror = () => {
    es.close();
    onStreamError('Connection to progress stream interrupted.');
  };

  return () => es.close();
}

export async function renderPdfFromDocument(
  document: StudyBookDocument,
  options: Partial<GenerationOptions>
): Promise<{ blob: Blob; validation: LayoutValidationReport | null }> {
  const res = await fetch(`${API_BASE}/pdf/render`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document, options, mode: 'pdf' }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'PDF rendering failed.' }));
    throw new Error(err.message || 'PDF rendering failed.');
  }

  const validationHeader = res.headers.get('X-Layout-Validation');
  let validation: LayoutValidationReport | null = null;
  if (validationHeader) {
    try {
      validation = JSON.parse(validationHeader) as LayoutValidationReport;
    } catch {
      validation = null;
    }
  }
  const blob = await res.blob();
  return { blob, validation };
}

export async function renderHtmlPreviewFromDocument(
  document: StudyBookDocument,
  options: Partial<GenerationOptions>
): Promise<string> {
  const res = await fetch(`${API_BASE}/pdf/render`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document, options, mode: 'html' }),
  });
  if (!res.ok) {
    throw new Error('Failed to render HTML study book preview.');
  }
  return res.text();
}

export async function renderDiagramSvg(
  spec: DiagramSpec,
  themeId: PdfThemeId
): Promise<string> {
  const res = await fetch(`${API_BASE}/diagrams/svg`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ spec, themeId }),
  });
  if (!res.ok) return '';
  const data = await res.json();
  return data.svg || '';
}
