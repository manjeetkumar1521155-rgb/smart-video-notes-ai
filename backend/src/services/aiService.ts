import crypto from 'node:crypto';
import { config, detectConfiguredAiProvider } from '../config.js';
import {
  ChapterSection,
  DiagramSpec,
  GenerationOptions,
  GlossaryItem,
  QuestionAnswerItem,
  RevisionChapterItem,
  StudyBookDocument,
  TopicSection,
  TranscriptResult,
  VideoMetadata,
} from '../types/notes.js';
import { TranscriptChunk, buildCoverageReport } from './chunkingService.js';

export class AiServiceError extends Error {
  constructor(
    public readonly code: 'AI_NOT_CONFIGURED' | 'AI_PROVIDER_ERROR' | 'AI_PARSE_ERROR',
    message: string,
    public readonly statusCode = 502,
    public readonly details?: string
  ) {
    super(message);
    this.name = 'AiServiceError';
  }
}

interface AiJsonCallParams {
  systemPrompt: string;
  userPrompt: string;
  imageInline?: { mimeType: string; data: string } | null;
  temperature?: number;
}

function parseLooseJson<T>(rawText: string): T {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Attempt extracting outermost JSON object
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new AiServiceError(
      'AI_PARSE_ERROR',
      'The AI model returned malformed JSON that could not be parsed.',
      502
    );
  }
}

async function callGeminiJson<T>(params: AiJsonCallParams): Promise<T> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.geminiModel
  )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

  const parts: Array<Record<string, unknown>> = [{ text: params.userPrompt }];
  if (params.imageInline) {
    parts.push({
      inline_data: {
        mime_type: params.imageInline.mimeType,
        data: params.imageInline.data,
      },
    });
  }

  const body = {
    system_instruction: {
      parts: [{ text: params.systemPrompt }],
    },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: params.temperature ?? 0.25,
      responseMimeType: 'application/json',
      maxOutputTokens: 8192,
    },
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AiServiceError(
      'AI_PROVIDER_ERROR',
      `Gemini API error (${res.status}). Verify your GEMINI_API_KEY and model availability.`,
      502,
      errText.slice(0, 400)
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!text) {
    throw new AiServiceError('AI_PROVIDER_ERROR', 'Gemini API returned an empty response.', 502);
  }
  return parseLooseJson<T>(text);
}

async function callOpenAiJson<T>(params: AiJsonCallParams): Promise<T> {
  const userContent: Array<Record<string, unknown>> = [
    { type: 'text', text: params.userPrompt },
  ];
  if (params.imageInline) {
    userContent.push({
      type: 'image_url',
      image_url: {
        url: `data:${params.imageInline.mimeType};base64,${params.imageInline.data}`,
      },
    });
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: config.openaiModel,
      temperature: params.temperature ?? 0.25,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: userContent },
      ],
    }),
    signal: AbortSignal.timeout(90000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AiServiceError(
      'AI_PROVIDER_ERROR',
      `OpenAI API error (${res.status}). Verify your OPENAI_API_KEY and model availability.`,
      502,
      errText.slice(0, 400)
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || '';
  if (!text) {
    throw new AiServiceError('AI_PROVIDER_ERROR', 'OpenAI API returned an empty response.', 502);
  }
  return parseLooseJson<T>(text);
}

async function callStructuredAi<T>(params: AiJsonCallParams): Promise<T> {
  const provider = detectConfiguredAiProvider();
  if (!provider) {
    throw new AiServiceError(
      'AI_NOT_CONFIGURED',
      'No AI API key is configured on the server. Set GEMINI_API_KEY or OPENAI_API_KEY in the .env file and restart the backend.',
      503
    );
  }

  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      if (provider === 'gemini') {
        return await callGeminiJson<T>(params);
      }
      return await callOpenAiJson<T>(params);
    } catch (err) {
      lastErr = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
  }
  throw lastErr;
}

function languageInstruction(language: GenerationOptions['language']): string {
  if (language === 'Hindi') {
    return 'Write all headings, explanations, definitions, key points, examples, warnings, Q&A, and summaries in clear, natural Devanagari Hindi (हिन्दी). Keep standard technical identifiers, programming code, syntax, and mathematical symbols in standard form with Hindi explanations.';
  }
  if (language === 'Hinglish') {
    return 'Write all explanations, headings, definitions, key points, examples, warnings, Q&A, and summaries in natural Hinglish (Roman script blending everyday Hindi with standard English technical terminology, just like Indian educators explain concepts).';
  }
  return 'Write all content in clear, authoritative, educational English.';
}

interface ChunkAiResponse {
  chapters: Array<{
    title: string;
    startTimestamp: string;
    endTimestamp: string;
    overview: string;
    chapterSummary: string[];
    topics: Array<{
      title: string;
      timestamp: string;
      detailedExplanation: string[];
      highlightedKeywords: string[];
      definitions: Array<{ term: string; definition: string; context?: string }>;
      keyPoints: Array<{ title: string; point: string }>;
      concepts: Array<{ title: string; explanation: string }>;
      warnings: Array<{ title: string; mistake: string; correction: string }>;
      stepByStep: Array<{ stepNumber: number; title: string; description: string }>;
      examples: Array<{
        title: string;
        problem: string;
        walkthrough: string;
        takeaway?: string;
      }>;
      formulas: Array<{
        name: string;
        expression: string;
        variables: Array<{ symbol: string; meaning: string }>;
        calculationExample?: string;
      }>;
      codeBlocks: Array<{
        language: string;
        title?: string;
        code: string;
        explanation: string;
        commandOutput?: string;
      }>;
      tables: Array<{ title: string; headers: string[]; rows: string[][] }>;
      diagrams: Array<DiagramSpec>;
      advantagesDisadvantages?: {
        advantages: string[];
        disadvantages: string[];
      } | null;
    }>;
  }>;
}

interface SummaryAiResponse {
  bookTitle: string;
  subtitle: string;
  subjectCategory: string;
  executiveOverview: string;
  keywordsGlossary: GlossaryItem[];
  questionsAndAnswers: QuestionAnswerItem[];
  revisionNotes: RevisionChapterItem[];
  finalSummary: {
    keyTakeaways: string[];
    conclusion: string;
  };
}

function sanitizeDiagramSpec(raw: Partial<DiagramSpec>, idx: number): DiagramSpec | null {
  if (!raw || !Array.isArray(raw.nodes) || raw.nodes.length < 2) return null;
  const nodes = raw.nodes
    .filter((n) => n && n.id && n.label)
    .slice(0, 10)
    .map((n) => ({
      id: String(n.id),
      label: String(n.label).slice(0, 60),
      sublabel: n.sublabel ? String(n.sublabel).slice(0, 50) : undefined,
      role: n.role || 'process',
      group: n.group ? String(n.group) : undefined,
    }));

  if (nodes.length < 2) return null;
  const validIds = new Set(nodes.map((n) => n.id));
  const edges = (Array.isArray(raw.edges) ? raw.edges : [])
    .filter((e) => e && validIds.has(String(e.from)) && validIds.has(String(e.to)))
    .slice(0, 16)
    .map((e) => ({
      from: String(e.from),
      to: String(e.to),
      label: e.label ? String(e.label).slice(0, 32) : undefined,
      style: e.style === 'dashed' ? ('dashed' as const) : ('solid' as const),
    }));

  return {
    id: raw.id || `diag-${idx + 1}`,
    type: raw.type || 'flowchart',
    title: raw.title || 'Concept Diagram',
    caption: raw.caption || '',
    direction: raw.direction === 'LR' ? 'LR' : 'TB',
    nodes,
    edges,
  };
}

function normalizeTopic(raw: ChunkAiResponse['chapters'][number]['topics'][number], idx: number, options: GenerationOptions): TopicSection {
  const diagrams: DiagramSpec[] = options.includeDiagrams
    ? (Array.isArray(raw.diagrams) ? raw.diagrams : [])
        .map((d, dIdx) => sanitizeDiagramSpec(d, dIdx))
        .filter((d): d is DiagramSpec => d !== null)
    : [];

  return {
    id: `topic-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
    title: raw.title || `Topic ${idx + 1}`,
    timestamp: raw.timestamp || '00:00',
    detailedExplanation: Array.isArray(raw.detailedExplanation)
      ? raw.detailedExplanation.filter((p) => typeof p === 'string' && p.trim().length > 0)
      : [],
    highlightedKeywords: Array.isArray(raw.highlightedKeywords)
      ? raw.highlightedKeywords.filter((k) => typeof k === 'string' && k.trim().length > 0)
      : [],
    definitions: Array.isArray(raw.definitions) ? raw.definitions : [],
    keyPoints: Array.isArray(raw.keyPoints) ? raw.keyPoints : [],
    concepts: Array.isArray(raw.concepts) ? raw.concepts : [],
    warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
    stepByStep: Array.isArray(raw.stepByStep) ? raw.stepByStep : [],
    examples: Array.isArray(raw.examples) ? raw.examples : [],
    formulas: Array.isArray(raw.formulas) ? raw.formulas : [],
    codeBlocks: options.includeCode && Array.isArray(raw.codeBlocks) ? raw.codeBlocks : [],
    tables: Array.isArray(raw.tables) ? raw.tables : [],
    diagrams,
    advantagesDisadvantages:
      raw.advantagesDisadvantages &&
      (raw.advantagesDisadvantages.advantages?.length > 0 ||
        raw.advantagesDisadvantages.disadvantages?.length > 0)
        ? raw.advantagesDisadvantages
        : null,
  };
}

export async function generateStructuredStudyBook(params: {
  metadata: VideoMetadata;
  transcript: TranscriptResult;
  chunks: TranscriptChunk[];
  options: GenerationOptions;
  thumbnailInline: { mimeType: string; data: string } | null;
  onProgress: (stage: string, message: string, percent: number) => void;
}): Promise<StudyBookDocument> {
  const { metadata, transcript, chunks, options, thumbnailInline, onProgress } = params;

  // Step A: Optional authorized visual thumbnail inspection
  let visualAnalyzed = false;
  let visualNotes =
    'In-video frames and slides were not accessible; notes are generated exclusively from the verified video transcript.';
  let visualInsights: string | null = null;

  if (thumbnailInline) {
    onProgress('visual', 'Inspecting authorized video thumbnail for visual context...', 30);
    try {
      const visRes = await callStructuredAi<{
        hasReadableEducationalText: boolean;
        summary: string;
      }>({
        systemPrompt:
          'You inspect a YouTube video thumbnail image. Return JSON {"hasReadableEducationalText": boolean, "summary": string}. Only report text, diagrams, or visual context actually visible in the thumbnail. Never guess video slides not shown.',
        userPrompt: `Video title: "${metadata.title}". Inspect the thumbnail image and extract any visible diagram labels, title text, or visual context.`,
        imageInline: thumbnailInline,
        temperature: 0.1,
      });
      visualAnalyzed = true;
      if (visRes.hasReadableEducationalText && visRes.summary) {
        visualInsights = visRes.summary;
        visualNotes = `Official thumbnail inspected: ${visRes.summary}. Note: Full frame-by-frame video slides were not accessed.`;
      } else {
        visualNotes =
          'Official video thumbnail inspected (no detailed diagram/slide text present). Full frame-by-frame video slides were not accessed.';
      }
    } catch {
      visualAnalyzed = false;
    }
  }

  // Step B: Process every transcript chunk sequentially to preserve chronology and never drop sections
  const allChapters: ChapterSection[] = [];
  const successfulChunkIndices: number[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const progressPct = Math.round(35 + ((i + 1) / chunks.length) * 40);
    onProgress(
      'ai_chunks',
      `Analyzing transcript chunk ${i + 1} of ${chunks.length} (${chunk.startTimestamp} – ${chunk.endTimestamp})...`,
      progressPct
    );

    const matchingDescChapters = metadata.chaptersFromDescription.filter(
      (c) => c.seconds >= chunk.startSeconds - 30 && c.seconds <= chunk.endSeconds + 30
    );

    const detailDirective =
      options.detailLevel === 'detailed'
        ? 'Generate COMPREHENSIVE, textbook-grade detailed notes. Do NOT compress spoken explanations into short 1-sentence summaries. Preserve every nuance, reasoning step, example, command, formula, and edge case discussed in this chunk.'
        : 'Generate crisp, structured, exam-oriented REVISION notes while still preserving key definitions, formulas, code snippets, and timestamps accurately.';

    const systemPrompt = `You are an expert educational textbook author and curriculum designer.
${languageInstruction(options.language)}
${detailDirective}

STRICT GROUNDING RULES:
1. Base EVERY fact, explanation, formula, code snippet, and example strictly on the provided transcript segment. NEVER invent unmentioned formulas, code, or facts.
2. Preserve chronological topic order using the exact [MM:SS] / [HH:MM:SS] timestamps from the transcript.
3. Include specialized sections (formulas, codeBlocks, tables, diagrams, warnings, advantagesDisadvantages, stepByStep, examples) ONLY when genuinely relevant to what is taught in this transcript chunk. Otherwise use [] or null.
4. For codeBlocks: include actual code or CLI commands discussed in the video, plus commandOutput if discussed/shown.
5. For diagrams (${options.includeDiagrams ? 'ENABLED' : 'DISABLED - return []'}): output clean structured graph specs with 3 to 7 concise nodes and directed edges representing processes, architectures, flowcharts, DB relationships, or concept hierarchies actually explained in the video.
6. Return valid JSON matching the exact schema requested.`;

    const userPrompt = `VIDEO METADATA:
- Title: ${metadata.title}
- Channel: ${metadata.channelName}
- Chunk ${i + 1} of ${chunks.length} | Time Window: ${chunk.startTimestamp} to ${chunk.endTimestamp}
${
  matchingDescChapters.length > 0
    ? `- Creator Chapter Markers in this window:\n${matchingDescChapters
        .map((c) => `  * [${c.timestamp}] ${c.title}`)
        .join('\n')}`
    : ''
}

TRANSCRIPT CHUNK:
${chunk.formattedText}

Return JSON with this exact structure:
{
  "chapters": [
    {
      "title": "Chapter title reflecting this section",
      "startTimestamp": "${chunk.startTimestamp}",
      "endTimestamp": "${chunk.endTimestamp}",
      "overview": "2-3 sentence chapter overview",
      "chapterSummary": ["Key takeaway 1", "Key takeaway 2"],
      "topics": [
        {
          "title": "Topic title",
          "timestamp": "MM:SS",
          "detailedExplanation": ["Paragraph 1...", "Paragraph 2..."],
          "highlightedKeywords": ["Keyword1", "Keyword2"],
          "definitions": [{"term": "...", "definition": "...", "context": "..."}],
          "keyPoints": [{"title": "...", "point": "..."}],
          "concepts": [{"title": "...", "explanation": "..."}],
          "warnings": [{"title": "Common Mistake", "mistake": "...", "correction": "..."}],
          "stepByStep": [{"stepNumber": 1, "title": "...", "description": "..."}],
          "examples": [{"title": "...", "problem": "...", "walkthrough": "...", "takeaway": "..."}],
          "formulas": [{"name": "...", "expression": "...", "variables": [{"symbol": "...", "meaning": "..."}], "calculationExample": "..."}],
          "codeBlocks": [{"language": "python", "title": "...", "code": "...", "explanation": "...", "commandOutput": "..."}],
          "tables": [{"title": "...", "headers": ["Col1", "Col2"], "rows": [["A", "B"]]}],
          "diagrams": [
            {
              "id": "d1",
              "type": "flowchart | architecture | process | er_diagram | network | labeled_diagram",
              "title": "Diagram Title",
              "caption": "Short explanation",
              "direction": "TB | LR",
              "nodes": [{"id": "n1", "label": "Short Label", "sublabel": "Optional detail", "role": "start | process | decision | data | end"}],
              "edges": [{"from": "n1", "to": "n2", "label": "Optional edge label", "style": "solid | dashed"}]
            }
          ],
          "advantagesDisadvantages": {"advantages": ["..."], "disadvantages": ["..."]}
        }
      ]
    }
  ]
}`;

    const chunkResult = await callStructuredAi<ChunkAiResponse>({
      systemPrompt,
      userPrompt,
      temperature: 0.2,
    });

    if (Array.isArray(chunkResult.chapters) && chunkResult.chapters.length > 0) {
      successfulChunkIndices.push(i);
      for (const ch of chunkResult.chapters) {
        const chapterNum = allChapters.length + 1;
        const normalizedTopics = (Array.isArray(ch.topics) ? ch.topics : []).map((t, tIdx) =>
          normalizeTopic(t, tIdx, options)
        );
        if (normalizedTopics.length === 0) continue;

        allChapters.push({
          id: `chapter-${chapterNum}`,
          chapterNumber: chapterNum,
          title: ch.title || `Chapter ${chapterNum}`,
          startTimestamp: ch.startTimestamp || chunk.startTimestamp,
          endTimestamp: ch.endTimestamp || chunk.endTimestamp,
          overview: ch.overview || '',
          topics: normalizedTopics,
          chapterSummary: Array.isArray(ch.chapterSummary) ? ch.chapterSummary : [],
        });
      }
    }
  }

  if (allChapters.length === 0) {
    throw new AiServiceError(
      'AI_PROVIDER_ERROR',
      'Unable to extract structured chapters from the video transcript.',
      502
    );
  }

  // Step C: Generate Executive Book Metadata, Glossary, Q&A, and Revision Notes
  onProgress('synthesis', 'Organizing glossary, revision notes, and Q&A...', 80);

  const chapterDigest = allChapters
    .map(
      (c) =>
        `Chapter ${c.chapterNumber} [${c.startTimestamp}-${c.endTimestamp}]: ${c.title}\n` +
        `Topics: ${c.topics.map((t) => `${t.title} (${t.timestamp})`).join('; ')}\n` +
        `Keywords: ${c.topics.flatMap((t) => t.highlightedKeywords).slice(0, 10).join(', ')}\n` +
        `Summary: ${c.chapterSummary.join(' | ')}`
    )
    .join('\n\n');

  const summarySystem = `You are finalizing an educational study book generated from a YouTube lecture.
${languageInstruction(options.language)}
Base all glossary terms, Q&A, revision notes, and final summary strictly on the provided chapter digest from the video. Do not invent external material. Return valid JSON.`;

  const summaryUser = `VIDEO TITLE: ${metadata.title}
CHANNEL: ${metadata.channelName}
DURATION: ${metadata.durationFormatted}
INCLUDE Q&A: ${options.includeQA ? 'YES (generate 6-10 insightful Q&As with answers & timestamps)' : 'NO (return empty array [])'}

CHAPTER DIGEST:
${chapterDigest}

Return JSON:
{
  "bookTitle": "Clean educational study guide title based on the video",
  "subtitle": "Concise descriptive subtitle",
  "subjectCategory": "e.g., Computer Science / Mathematics / Physics / Biology / General",
  "executiveOverview": "Rich 1-paragraph overview of what the learner masters in this guide",
  "keywordsGlossary": [
    {"term": "Keyword", "meaning": "Clear definition from the video", "timestamp": "MM:SS"}
  ],
  "questionsAndAnswers": [
    {"question": "...", "answer": "...", "difficulty": "Basic | Intermediate | Advanced", "timestamp": "MM:SS"}
  ],
  "revisionNotes": [
    {"chapterTitle": "Chapter 1: ...", "bulletPoints": ["..."], "quickTip": "..."}
  ],
  "finalSummary": {
    "keyTakeaways": ["Takeaway 1", "Takeaway 2"],
    "conclusion": "Concise closing synthesis"
  }
}`;

  const summaryData = await callStructuredAi<SummaryAiResponse>({
    systemPrompt: summarySystem,
    userPrompt: summaryUser,
    temperature: 0.2,
  });

  const coverage = buildCoverageReport({
    transcript,
    chunks,
    chapters: allChapters,
    successfulChunkIndices,
    visualAnalyzed,
    visualNotes,
  });

  return {
    id: crypto.randomUUID(),
    generatedAt: new Date().toISOString(),
    options,
    video: {
      videoId: metadata.videoId,
      url: metadata.url,
      title: metadata.title,
      channelName: metadata.channelName,
      durationFormatted: metadata.durationFormatted,
      thumbnailUrl: metadata.thumbnailUrl,
    },
    bookTitle: summaryData.bookTitle || metadata.title,
    subtitle: summaryData.subtitle || `Comprehensive Study Notes from ${metadata.channelName}`,
    subjectCategory: summaryData.subjectCategory || 'Educational Study Guide',
    executiveOverview: summaryData.executiveOverview || '',
    visualInsights,
    chapters: allChapters,
    keywordsGlossary: Array.isArray(summaryData.keywordsGlossary)
      ? summaryData.keywordsGlossary
      : [],
    questionsAndAnswers:
      options.includeQA && Array.isArray(summaryData.questionsAndAnswers)
        ? summaryData.questionsAndAnswers
        : [],
    revisionNotes: Array.isArray(summaryData.revisionNotes)
      ? summaryData.revisionNotes
      : [],
    finalSummary: summaryData.finalSummary || {
      keyTakeaways: [],
      conclusion: '',
    },
    coverage,
  };
}
