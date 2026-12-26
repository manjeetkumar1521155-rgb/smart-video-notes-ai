import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { PdfThemeId, StudyBookDocument } from '../types/notes';
import { DiagramSvgPreview } from './DiagramSvgPreview';

interface StructuredEditorProps {
  document: StudyBookDocument;
  themeId: PdfThemeId;
  onChange: (updated: StudyBookDocument) => void;
  onApplyAndRefreshPdf: () => void;
  isRenderingPdf: boolean;
}

export function StructuredEditor({
  document,
  themeId,
  onChange,
  onApplyAndRefreshPdf,
  isRenderingPdf,
}: StructuredEditorProps) {
  const updateChapter = (chIdx: number, patch: Partial<StudyBookDocument['chapters'][number]>) => {
    const nextChapters = document.chapters.map((ch, i) =>
      i === chIdx ? { ...ch, ...patch } : ch
    );
    onChange({ ...document, chapters: nextChapters });
  };

  const updateTopic = (
    chIdx: number,
    tIdx: number,
    patch: Partial<StudyBookDocument['chapters'][number]['topics'][number]>
  ) => {
    const nextChapters = document.chapters.map((ch, i) => {
      if (i !== chIdx) return ch;
      const nextTopics = ch.topics.map((t, j) => (j === tIdx ? { ...t, ...patch } : t));
      return { ...ch, topics: nextTopics };
    });
    onChange({ ...document, chapters: nextChapters });
  };

  const removeTopic = (chIdx: number, tIdx: number) => {
    const nextChapters = document.chapters.map((ch, i) => {
      if (i !== chIdx) return ch;
      return { ...ch, topics: ch.topics.filter((_, j) => j !== tIdx) };
    });
    onChange({ ...document, chapters: nextChapters });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 dark:border-indigo-900 dark:bg-indigo-950/40">
        <div>
          <h4 className="text-sm font-bold text-indigo-950 dark:text-indigo-100">
            Interactive Notes Editor
          </h4>
          <p className="text-xs text-indigo-700 dark:text-indigo-300">
            Edit titles, explanations, definitions, code, or Q&amp;A below, then apply your changes directly to the PDF without re-running AI.
          </p>
        </div>
        <button
          type="button"
          onClick={onApplyAndRefreshPdf}
          disabled={isRenderingPdf}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRenderingPdf ? 'animate-spin' : ''}`} />
          Apply Edits &amp; Refresh PDF
        </button>
      </div>

      {/* Book Cover Metadata */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h4 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Book Cover Details
        </h4>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Study Book Title
            </label>
            <input
              type="text"
              value={document.bookTitle}
              onChange={(e) => onChange({ ...document, bookTitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Subtitle
            </label>
            <input
              type="text"
              value={document.subtitle}
              onChange={(e) => onChange({ ...document, subtitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Executive Overview
          </label>
          <textarea
            rows={3}
            value={document.executiveOverview}
            onChange={(e) => onChange({ ...document, executiveOverview: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>
      </div>

      {/* Chapters & Topics */}
      {document.chapters.map((ch, chIdx) => (
        <div
          key={ch.id}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-4 flex flex-wrap items-center gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
            <span className="rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white">
              Chapter {ch.chapterNumber}
            </span>
            <input
              type="text"
              value={ch.title}
              onChange={(e) => updateChapter(chIdx, { title: e.target.value })}
              className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <span className="font-mono text-xs text-slate-500">
              {ch.startTimestamp} – {ch.endTimestamp}
            </span>
          </div>

          <div className="mb-4">
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              Chapter Overview
            </label>
            <textarea
              rows={2}
              value={ch.overview}
              onChange={(e) => updateChapter(chIdx, { overview: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            />
          </div>

          <div className="space-y-4">
            {ch.topics.map((topic, tIdx) => (
              <div
                key={topic.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-blue-600 dark:text-blue-400">
                    {ch.chapterNumber}.{tIdx + 1}
                  </span>
                  <input
                    type="text"
                    value={topic.title}
                    onChange={(e) => updateTopic(chIdx, tIdx, { title: e.target.value })}
                    className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={topic.timestamp}
                    onChange={(e) => updateTopic(chIdx, tIdx, { timestamp: e.target.value })}
                    className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  />
                  {ch.topics.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeTopic(chIdx, tIdx)}
                      title="Delete topic"
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Paragraphs */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-500">
                    Detailed Explanations
                  </label>
                  {topic.detailedExplanation.map((para, pIdx) => (
                    <textarea
                      key={pIdx}
                      rows={3}
                      value={para}
                      onChange={(e) => {
                        const next = [...topic.detailedExplanation];
                        next[pIdx] = e.target.value;
                        updateTopic(chIdx, tIdx, { detailedExplanation: next });
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      updateTopic(chIdx, tIdx, {
                        detailedExplanation: [...topic.detailedExplanation, ''],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Paragraph
                  </button>
                </div>

                {/* Definitions */}
                {topic.definitions.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-blue-600 dark:text-blue-400">
                      Definitions
                    </div>
                    {topic.definitions.map((def, dIdx) => (
                      <div
                        key={dIdx}
                        className="grid gap-2 rounded-lg border border-blue-200 bg-blue-50/70 p-2.5 dark:border-blue-900 dark:bg-blue-950/30 sm:grid-cols-[180px_1fr]"
                      >
                        <input
                          type="text"
                          value={def.term}
                          onChange={(e) => {
                            const next = [...topic.definitions];
                            next[dIdx] = { ...def, term: e.target.value };
                            updateTopic(chIdx, tIdx, { definitions: next });
                          }}
                          className="rounded border border-blue-200 bg-white px-2 py-1 text-xs font-bold dark:border-blue-800 dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          value={def.definition}
                          onChange={(e) => {
                            const next = [...topic.definitions];
                            next[dIdx] = { ...def, definition: e.target.value };
                            updateTopic(chIdx, tIdx, { definitions: next });
                          }}
                          className="rounded border border-blue-200 bg-white px-2 py-1 text-xs dark:border-blue-800 dark:bg-slate-900"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Code Blocks */}
                {topic.codeBlocks.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-violet-600 dark:text-violet-400">
                      Code &amp; Commands
                    </div>
                    {topic.codeBlocks.map((cb, cIdx) => (
                      <div
                        key={cIdx}
                        className="rounded-lg border border-slate-300 bg-slate-900 p-2.5 text-white dark:border-slate-700"
                      >
                        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                          <span>{cb.title || 'Code Block'}</span>
                          <span className="font-mono uppercase text-sky-400">{cb.language}</span>
                        </div>
                        <textarea
                          rows={4}
                          value={cb.code}
                          onChange={(e) => {
                            const next = [...topic.codeBlocks];
                            next[cIdx] = { ...cb, code: e.target.value };
                            updateTopic(chIdx, tIdx, { codeBlocks: next });
                          }}
                          className="w-full rounded bg-slate-950 p-2 font-mono text-xs text-slate-100"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Diagrams Preview */}
                {topic.diagrams.length > 0 && (
                  <div className="mt-3 grid gap-3">
                    {topic.diagrams.map((diag) => (
                      <DiagramSvgPreview key={diag.id} spec={diag} themeId={themeId} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Q&A Editor */}
      {document.questionsAndAnswers.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h4 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Questions &amp; Answers
          </h4>
          <div className="space-y-3">
            {document.questionsAndAnswers.map((qa, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <input
                  type="text"
                  value={qa.question}
                  onChange={(e) => {
                    const next = [...document.questionsAndAnswers];
                    next[idx] = { ...qa, question: e.target.value };
                    onChange({ ...document, questionsAndAnswers: next });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <textarea
                  rows={2}
                  value={qa.answer}
                  onChange={(e) => {
                    const next = [...document.questionsAndAnswers];
                    next[idx] = { ...qa, answer: e.target.value };
                    onChange({ ...document, questionsAndAnswers: next });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
