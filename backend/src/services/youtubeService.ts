import { Innertube } from 'youtubei.js';
import { config } from '../config.js';
import {
  CaptionTrackInfo,
  OutputLanguage,
  TranscriptResult,
  TranscriptSegment,
  VideoMetadata,
} from '../types/notes.js';

export class VideoProcessingError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_URL'
      | 'VIDEO_UNAVAILABLE'
      | 'VIDEO_TOO_LONG'
      | 'TRANSCRIPT_UNAVAILABLE'
      | 'NETWORK_ERROR',
    message: string,
    public readonly statusCode = 422,
    public readonly details?: string
  ) {
    super(message);
    this.name = 'VideoProcessingError';
  }
}

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let candidate: string | null = null;

  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] || null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) {
        candidate = parts[1];
      }
    }
  }

  if (!candidate || !VIDEO_ID_REGEX.test(candidate)) {
    return null;
  }
  return candidate;
}

export function formatTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function parseDescriptionChapters(
  description: string
): Array<{ timestamp: string; seconds: number; title: string }> {
  if (!description) return [];
  const chapters: Array<{ timestamp: string; seconds: number; title: string }> = [];
  const lines = description.split(/\r?\n/);
  const lineRegex = /(?:^|\s)((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-–—|:]?\s+(.+)$/;

  for (const line of lines) {
    const match = line.trim().match(lineRegex);
    if (!match) continue;
    const rawTs = match[1];
    const title = match[2].trim();
    if (!title || title.length > 120) continue;

    const parts = rawTs.split(':').map(Number);
    let seconds = 0;
    if (parts.length === 3) {
      seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
    } else if (parts.length === 2) {
      seconds = parts[0] * 60 + parts[1];
    }
    chapters.push({ timestamp: formatTimestamp(seconds), seconds, title });
  }

  return chapters;
}

let innertubePromise: Promise<Innertube> | null = null;
async function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    innertubePromise = Innertube.create({
      retrieve_player: false,
      generate_session_locally: true,
    }).catch((err) => {
      innertubePromise = null;
      throw err;
    });
  }
  return innertubePromise;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

async function fetchOEmbedFallback(videoId: string): Promise<{
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
} | null> {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
  } catch {
    return null;
  }
}

interface WatchPagePlayerData {
  title: string;
  channelName: string;
  durationSeconds: number;
  description: string;
  thumbnailUrl: string;
  captionTracks: CaptionTrackInfo[];
  playabilityStatus?: string;
  playabilityReason?: string;
}

async function fetchWatchPagePlayerData(videoId: string): Promise<WatchPagePlayerData | null> {
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}&hl=en`;
    const res = await fetch(watchUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const html = await res.text();

    const marker = 'ytInitialPlayerResponse = ';
    const startIdx = html.indexOf(marker);
    if (startIdx === -1) return null;

    const jsonStart = startIdx + marker.length;
    let braceCount = 0;
    let inString = false;
    let escaped = false;
    let endIdx = -1;

    for (let i = jsonStart; i < html.length; i++) {
      const ch = html[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === '{') braceCount++;
        else if (ch === '}') {
          braceCount--;
          if (braceCount === 0) {
            endIdx = i + 1;
            break;
          }
        }
      }
    }

    if (endIdx === -1) return null;
    const player = JSON.parse(html.slice(jsonStart, endIdx));

    const playabilityStatus = player?.playabilityStatus?.status;
    const playabilityReason =
      player?.playabilityStatus?.reason ||
      player?.playabilityStatus?.errorScreen?.playerErrorMessageRenderer?.reason?.simpleText;

    const details = player?.videoDetails || {};
    const rawTracks: Array<{
      baseUrl?: string;
      languageCode?: string;
      kind?: string;
      name?: { simpleText?: string; runs?: Array<{ text?: string }> };
    }> = player?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];

    const captionTracks: CaptionTrackInfo[] = rawTracks
      .filter((t) => t.languageCode && t.baseUrl)
      .map((t) => ({
        languageCode: t.languageCode!,
        name:
          t.name?.simpleText ||
          t.name?.runs?.map((r) => r.text || '').join('') ||
          t.languageCode!,
        isAutoGenerated: t.kind === 'asr',
        baseUrl: t.baseUrl,
      }));

    const thumbs: Array<{ url?: string }> = details?.thumbnail?.thumbnails || [];
    const bestThumb =
      thumbs[thumbs.length - 1]?.url ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    return {
      title: details.title || '',
      channelName: details.author || '',
      durationSeconds: Number(details.lengthSeconds || 0),
      description: details.shortDescription || '',
      thumbnailUrl: bestThumb,
      captionTracks,
      playabilityStatus,
      playabilityReason,
    };
  } catch {
    return null;
  }
}

export async function inspectYouTubeVideo(rawUrl: string): Promise<VideoMetadata> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    throw new VideoProcessingError(
      'INVALID_URL',
      'Please enter a valid YouTube video URL (e.g., https://www.youtube.com/watch?v=... or https://youtu.be/...).',
      400
    );
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  // Try Innertube first, then watch-page / oEmbed enrichment
  let title = '';
  let channelName = '';
  let durationSeconds = 0;
  let description = '';
  let thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  let captionTracks: CaptionTrackInfo[] = [];
  let unavailableReason: string | undefined;

  try {
    const yt = await getInnertube();
    const info = await yt.getBasicInfo(videoId);
    const basic = info.basic_info;

    if (info.playability_status?.status && info.playability_status.status !== 'OK') {
      unavailableReason = info.playability_status.reason || 'Video is unavailable or restricted.';
    }

    title = basic.title || '';
    channelName = basic.author || basic.channel?.name || '';
    durationSeconds = Number(basic.duration || 0);
    description = basic.short_description || '';
    if (basic.thumbnail && basic.thumbnail.length > 0) {
      thumbnailUrl = basic.thumbnail[0].url;
    }

    const tracks = info.captions?.caption_tracks || [];
    captionTracks = tracks.map((t) => ({
      languageCode: t.language_code,
      name: t.name?.text || t.language_code,
      isAutoGenerated: t.kind === 'asr',
      baseUrl: t.base_url,
    }));
  } catch {
    // Fall through to watch-page / oEmbed fallback
  }

  if (!title || captionTracks.length === 0 || durationSeconds === 0) {
    const watchData = await fetchWatchPagePlayerData(videoId);
    if (watchData) {
      if (watchData.playabilityStatus && watchData.playabilityStatus !== 'OK' && !title) {
        unavailableReason = watchData.playabilityReason || unavailableReason;
      }
      if (!title && watchData.title) title = watchData.title;
      if (!channelName && watchData.channelName) channelName = watchData.channelName;
      if (!durationSeconds && watchData.durationSeconds) {
        durationSeconds = watchData.durationSeconds;
      }
      if (!description && watchData.description) description = watchData.description;
      if (watchData.thumbnailUrl) thumbnailUrl = watchData.thumbnailUrl;
      if (captionTracks.length === 0 && watchData.captionTracks.length > 0) {
        captionTracks = watchData.captionTracks;
      }
    }
  }

  if (!title) {
    const oembed = await fetchOEmbedFallback(videoId);
    if (oembed?.title) {
      title = oembed.title;
      channelName = channelName || oembed.author_name || 'YouTube Creator';
      thumbnailUrl = oembed.thumbnail_url || thumbnailUrl;
    }
  }

  if (!title) {
    throw new VideoProcessingError(
      'VIDEO_UNAVAILABLE',
      unavailableReason ||
        'This YouTube video could not be accessed. It may be private, deleted, age-restricted, or unreachable.',
      422
    );
  }

  if (durationSeconds > config.maxVideoDurationSeconds) {
    const maxHours = Math.round((config.maxVideoDurationSeconds / 3600) * 10) / 10;
    throw new VideoProcessingError(
      'VIDEO_TOO_LONG',
      `Video duration (${formatTimestamp(durationSeconds)}) exceeds the configured maximum limit of ${maxHours} hours.`,
      422
    );
  }

  return {
    videoId,
    url: canonicalUrl,
    title,
    channelName: channelName || 'YouTube Creator',
    durationSeconds,
    durationFormatted: durationSeconds > 0 ? formatTimestamp(durationSeconds) : 'Live / Unknown',
    thumbnailUrl,
    description,
    captionTracks,
    hasCaptions: captionTracks.length > 0,
    chaptersFromDescription: parseDescriptionChapters(description),
  };
}

function selectPreferredCaptionTrack(
  tracks: CaptionTrackInfo[],
  desiredLanguage: OutputLanguage
): CaptionTrackInfo | null {
  if (tracks.length === 0) return null;

  const priorityCodes: string[] =
    desiredLanguage === 'Hindi'
      ? ['hi', 'hi-IN', 'en-IN', 'en', 'en-US', 'en-GB']
      : desiredLanguage === 'Hinglish'
        ? ['hi', 'hi-IN', 'en-IN', 'en', 'en-US', 'en-GB']
        : ['en', 'en-US', 'en-GB', 'en-IN', 'hi', 'hi-IN'];

  // First pass: manual captions matching priority
  for (const code of priorityCodes) {
    const exactManual = tracks.find(
      (t) => !t.isAutoGenerated && t.languageCode.toLowerCase() === code.toLowerCase()
    );
    if (exactManual) return exactManual;
  }
  // Second pass: any caption (including auto-generated) matching priority
  for (const code of priorityCodes) {
    const exactAny = tracks.find(
      (t) => t.languageCode.toLowerCase() === code.toLowerCase()
    );
    if (exactAny) return exactAny;
  }
  // Third pass: prefix match (e.g. en-AU, hi-Latn)
  for (const code of priorityCodes) {
    const prefix = code.split('-')[0].toLowerCase();
    const prefixMatch = tracks.find((t) =>
      t.languageCode.toLowerCase().startsWith(prefix)
    );
    if (prefixMatch) return prefixMatch;
  }
  // Fallback to first manual track, then first available track
  return tracks.find((t) => !t.isAutoGenerated) || tracks[0];
}

async function fetchTimedTextSegments(baseUrl: string): Promise<TranscriptSegment[]> {
  // Prefer json3 format when supported by YouTube timedtext endpoint
  const urlObj = new URL(baseUrl);
  urlObj.searchParams.set('fmt', 'json3');

  const jsonRes = await fetch(urlObj.toString(), { signal: AbortSignal.timeout(12000) });
  if (jsonRes.ok) {
    const text = await jsonRes.text();
    if (text.trim().startsWith('{')) {
      const data = JSON.parse(text) as {
        events?: Array<{
          tStartMs?: number;
          dDurationMs?: number;
          segs?: Array<{ utf8?: string }>;
        }>;
      };
      const segments: TranscriptSegment[] = [];
      for (const ev of data.events || []) {
        if (!ev.segs) continue;
        const line = ev.segs
          .map((s) => s.utf8 || '')
          .join('')
          .replace(/\s+/g, ' ')
          .trim();
        if (!line || line === '\n') continue;
        const startSeconds = Math.floor((ev.tStartMs || 0) / 1000);
        const durationSeconds = Math.max(1, Math.round((ev.dDurationMs || 2000) / 1000));
        segments.push({
          text: decodeHtmlEntities(line),
          startSeconds,
          durationSeconds,
          timestamp: formatTimestamp(startSeconds),
        });
      }
      if (segments.length > 0) return segments;
    }
  }

  // Fallback to XML timedtext
  const xmlRes = await fetch(baseUrl, { signal: AbortSignal.timeout(12000) });
  if (!xmlRes.ok) return [];
  const xml = await xmlRes.text();
  const segments: TranscriptSegment[] = [];
  const tagRegex = /<text\s+start="([^"]+)"(?:\s+dur="([^"]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(xml)) !== null) {
    const startSeconds = Math.floor(parseFloat(match[1]) || 0);
    const durationSeconds = Math.max(1, Math.round(parseFloat(match[2] || '2')));
    const rawText = match[3]
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const cleaned = decodeHtmlEntities(rawText);
    if (!cleaned) continue;
    segments.push({
      text: cleaned,
      startSeconds,
      durationSeconds,
      timestamp: formatTimestamp(startSeconds),
    });
  }
  return segments;
}

export async function fetchYouTubeTranscript(
  metadata: VideoMetadata,
  desiredLanguage: OutputLanguage
): Promise<TranscriptResult> {
  if (!metadata.captionTracks || metadata.captionTracks.length === 0) {
    throw new VideoProcessingError(
      'TRANSCRIPT_UNAVAILABLE',
      'No captions or transcripts are available for this YouTube video. To ensure accuracy and never fabricate content, Smart Video Notes AI cannot generate notes without a verified transcript.',
      422,
      'Enable subtitles/captions on the video or try a video with English, Hindi, or auto-generated captions.'
    );
  }

  const chosenTrack = selectPreferredCaptionTrack(metadata.captionTracks, desiredLanguage);
  if (!chosenTrack) {
    throw new VideoProcessingError(
      'TRANSCRIPT_UNAVAILABLE',
      'Could not find a readable caption track for this video.',
      422
    );
  }

  let segments: TranscriptSegment[] = [];
  let sourceMethod: TranscriptResult['sourceMethod'] = 'timedtext';

  // Method 1: Direct timedtext from chosen caption track baseUrl
  if (chosenTrack.baseUrl) {
    try {
      segments = await fetchTimedTextSegments(chosenTrack.baseUrl);
      sourceMethod = 'timedtext';
    } catch {
      segments = [];
    }
  }

  // Method 2: youtubei.js getTranscript fallback
  if (segments.length === 0) {
    try {
      const yt = await getInnertube();
      const info = await yt.getInfo(metadata.videoId);
      const transcriptInfo = await info.getTranscript();
      const bodySegments =
        transcriptInfo?.transcript?.content?.body?.initial_segments || [];
      const extracted: TranscriptSegment[] = [];
      for (const seg of bodySegments) {
        const text = (seg as { snippet?: { text?: string } }).snippet?.text
          ?.replace(/\s+/g, ' ')
          .trim();
        const startMs = Number((seg as { start_ms?: string | number }).start_ms || 0);
        const endMs = Number((seg as { end_ms?: string | number }).end_ms || startMs + 2000);
        if (!text) continue;
        const startSeconds = Math.floor(startMs / 1000);
        extracted.push({
          text: decodeHtmlEntities(text),
          startSeconds,
          durationSeconds: Math.max(1, Math.round((endMs - startMs) / 1000)),
          timestamp: formatTimestamp(startSeconds),
        });
      }
      if (extracted.length > 0) {
        segments = extracted;
        sourceMethod = 'youtubei';
      }
    } catch {
      // Handled below if still empty
    }
  }

  // Method 3: Try any remaining caption track baseUrl if primary failed
  if (segments.length === 0) {
    for (const track of metadata.captionTracks) {
      if (track.baseUrl && track.baseUrl !== chosenTrack.baseUrl) {
        try {
          segments = await fetchTimedTextSegments(track.baseUrl);
          if (segments.length > 0) {
            sourceMethod = 'timedtext';
            break;
          }
        } catch {
          // continue trying other tracks
        }
      }
    }
  }

  if (segments.length === 0) {
    throw new VideoProcessingError(
      'TRANSCRIPT_UNAVAILABLE',
      'Captions metadata exists, but the transcript stream could not be retrieved from YouTube. Notes were not generated because source content is unavailable.',
      422
    );
  }

  const fullWordCount = segments.reduce(
    (sum, s) => sum + s.text.split(/\s+/).filter(Boolean).length,
    0
  );

  return {
    languageCode: chosenTrack.languageCode,
    languageName: chosenTrack.name,
    isAutoGenerated: chosenTrack.isAutoGenerated,
    segments,
    fullWordCount,
    sourceMethod,
  };
}

export async function fetchThumbnailAsBase64(
  thumbnailUrl: string
): Promise<{ mimeType: string; data: string } | null> {
  try {
    const res = await fetch(thumbnailUrl, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    const arrayBuffer = await res.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    return { mimeType: contentType.split(';')[0], data: base64 };
  } catch {
    return null;
  }
}
