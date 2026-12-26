import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import hljs from 'highlight.js';
import { PDF_THEMES, PdfThemePalette } from '../config.js';
import { GenerationOptions, StudyBookDocument } from '../types/notes.js';
import { renderDiagramToSvg } from './diagramRenderer.js';

const require = createRequire(import.meta.url);
let cachedFontCss: string | null = null;

function loadFontFaceBase64(pkgName: string, fileName: string): string | null {
  try {
    const pkgJsonPath = require.resolve(`${pkgName}/package.json`);
    const filePath = path.join(path.dirname(pkgJsonPath), 'files', fileName);
    if (!fs.existsSync(filePath)) return null;
    const b64 = fs.readFileSync(filePath).toString('base64');
    return `data:font/woff2;base64,${b64}`;
  } catch {
    return null;
  }
}

export function getEmbeddedFontCss(): string {
  if (cachedFontCss !== null) return cachedFontCss;

  const rules: string[] = [];
  const specs: Array<{
    family: string;
    pkg: string;
    file: string;
    weight: number;
    unicodeRange?: string;
  }> = [
    {
      family: 'Plus Jakarta Sans',
      pkg: '@fontsource/plus-jakarta-sans',
      file: 'plus-jakarta-sans-latin-400-normal.woff2',
      weight: 400,
    },
    {
      family: 'Plus Jakarta Sans',
      pkg: '@fontsource/plus-jakarta-sans',
      file: 'plus-jakarta-sans-latin-500-normal.woff2',
      weight: 500,
    },
    {
      family: 'Plus Jakarta Sans',
      pkg: '@fontsource/plus-jakarta-sans',
      file: 'plus-jakarta-sans-latin-600-normal.woff2',
      weight: 600,
    },
    {
      family: 'Plus Jakarta Sans',
      pkg: '@fontsource/plus-jakarta-sans',
      file: 'plus-jakarta-sans-latin-700-normal.woff2',
      weight: 700,
    },
    {
      family: 'Plus Jakarta Sans',
      pkg: '@fontsource/plus-jakarta-sans',
      file: 'plus-jakarta-sans-latin-800-normal.woff2',
      weight: 800,
    },
    {
      family: 'Noto Sans',
      pkg: '@fontsource/noto-sans',
      file: 'noto-sans-latin-400-normal.woff2',
      weight: 400,
    },
    {
      family: 'Noto Sans',
      pkg: '@fontsource/noto-sans',
      file: 'noto-sans-latin-700-normal.woff2',
      weight: 700,
    },
    {
      family: 'Noto Sans Devanagari',
      pkg: '@fontsource/noto-sans-devanagari',
      file: 'noto-sans-devanagari-devanagari-400-normal.woff2',
      weight: 400,
      unicodeRange: 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF',
    },
    {
      family: 'Noto Sans Devanagari',
      pkg: '@fontsource/noto-sans-devanagari',
      file: 'noto-sans-devanagari-devanagari-600-normal.woff2',
      weight: 600,
      unicodeRange: 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF',
    },
    {
      family: 'Noto Sans Devanagari',
      pkg: '@fontsource/noto-sans-devanagari',
      file: 'noto-sans-devanagari-devanagari-700-normal.woff2',
      weight: 700,
      unicodeRange: 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF',
    },
    {
      family: 'JetBrains Mono',
      pkg: '@fontsource/jetbrains-mono',
      file: 'jetbrains-mono-latin-400-normal.woff2',
      weight: 400,
    },
    {
      family: 'JetBrains Mono',
      pkg: '@fontsource/jetbrains-mono',
      file: 'jetbrains-mono-latin-600-normal.woff2',
      weight: 600,
    },
  ];

  for (const s of specs) {
    const uri = loadFontFaceBase64(s.pkg, s.file);
    if (!uri) continue;
    rules.push(`@font-face {
      font-family: '${s.family}';
      font-style: normal;
      font-weight: ${s.weight};
      font-display: swap;
      src: url('${uri}') format('woff2');
      ${s.unicodeRange ? `unicode-range: ${s.unicodeRange};` : ''}
    }`);
  }

  cachedFontCss = rules.join('\n');
  return cachedFontCss;
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlightParagraphKeywords(text: string, keywords: string[]): string {
  let html = escapeHtml(text);
  const valid = (keywords || [])
    .map((k) => k.trim())
    .filter((k) => k.length >= 3 && k.length <= 45)
    .sort((a, b) => b.length - a.length)
    .slice(0, 12);

  for (const kw of valid) {
    const escapedKw = escapeHtml(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      const regex = new RegExp(`(?<!<[^>]*)\\b(${escapedKw})\\b`, 'gi');
      let replacedOnce = false;
      html = html.replace(regex, (m) => {
        if (replacedOnce) return m;
        replacedOnce = true;
        return `<mark class="kw-mark">${m}</mark>`;
      });
    } catch {
      // Skip invalid regex for non-latin punctuation edge cases
    }
  }
  return html;
}

function highlightCodeHtml(code: string, language?: string): string {
  const cleanCode = String(code || '');
  try {
    if (language && hljs.getLanguage(language)) {
      return hljs.highlight(cleanCode, { language, ignoreIllegals: true }).value;
    }
    return hljs.highlightAuto(cleanCode).value;
  } catch {
    return escapeHtml(cleanCode);
  }
}

export function buildStudyBookHtml(
  doc: StudyBookDocument,
  overrideOptions?: Partial<GenerationOptions>,
  forScreenPreview = false
): string {
  const opts: GenerationOptions = {
    ...doc.options,
    ...overrideOptions,
  };
  const theme: PdfThemePalette = PDF_THEMES[opts.themeId] || PDF_THEMES['ocean-indigo'];
  const fontCss = getEmbeddedFontCss();

  const generatedDate = new Date(doc.generatedAt).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const tsBadge = (ts?: string) =>
    opts.includeTimestamps && ts
      ? `<span class="ts-badge">&#9201; ${escapeHtml(ts)}</span>`
      : '';

  // Table of Contents
  const tocRows = doc.chapters
    .map(
      (ch) => `
      <div class="toc-chapter">
        <div class="toc-ch-head">
          <span class="toc-ch-num" style="background: ${
            theme.chapterColors[(ch.chapterNumber - 1) % theme.chapterColors.length]
          };">Ch ${ch.chapterNumber}</span>
          <span class="toc-ch-title">${escapeHtml(ch.title)}</span>
          ${
            opts.includeTimestamps
              ? `<span class="toc-ts">${escapeHtml(ch.startTimestamp)} – ${escapeHtml(
                  ch.endTimestamp
                )}</span>`
              : ''
          }
        </div>
        <div class="toc-topics">
          ${ch.topics
            .map(
              (t, idx) => `
            <div class="toc-topic-item">
              <span>${ch.chapterNumber}.${idx + 1} ${escapeHtml(t.title)}</span>
              ${
                opts.includeTimestamps
                  ? `<span class="toc-topic-ts">${escapeHtml(t.timestamp)}</span>`
                  : ''
              }
            </div>`
            )
            .join('')}
        </div>
      </div>`
    )
    .join('');

  // Chapters & Topics
  const chaptersHtml = doc.chapters
    .map((ch) => {
      const chColor =
        theme.chapterColors[(ch.chapterNumber - 1) % theme.chapterColors.length];

      const topicsHtml = ch.topics
        .map((topic, tIdx) => {
          const paragraphsHtml = (topic.detailedExplanation || [])
            .map(
              (p) =>
                `<p class="prose-para">${highlightParagraphKeywords(
                  p,
                  topic.highlightedKeywords
                )}</p>`
            )
            .join('');

          const definitionsHtml =
            topic.definitions?.length > 0
              ? `<div class="callout-grid">
                  ${topic.definitions
                    .map(
                      (d) => `
                    <div class="callout-box box-blue">
                      <div class="box-label"><span class="dot dot-blue"></span> DEFINITION — ${escapeHtml(
                        d.term
                      )}</div>
                      <div class="box-body">${escapeHtml(d.definition)}</div>
                      ${
                        d.context
                          ? `<div class="box-sub">Context: ${escapeHtml(d.context)}</div>`
                          : ''
                      }
                    </div>`
                    )
                    .join('')}
                </div>`
              : '';

          const keyPointsHtml =
            topic.keyPoints?.length > 0
              ? `<div class="callout-box box-yellow">
                  <div class="box-label"><span class="dot dot-yellow"></span> IMPORTANT POINTS &amp; FACTS</div>
                  <ul class="box-list">
                    ${topic.keyPoints
                      .map(
                        (kp) =>
                          `<li><strong>${escapeHtml(kp.title)}:</strong> ${escapeHtml(
                            kp.point
                          )}</li>`
                      )
                      .join('')}
                  </ul>
                </div>`
              : '';

          const conceptsHtml =
            topic.concepts?.length > 0
              ? topic.concepts
                  .map(
                    (c) => `
                  <div class="callout-box box-purple">
                    <div class="box-label"><span class="dot dot-purple"></span> CORE CONCEPT — ${escapeHtml(
                      c.title
                    )}</div>
                    <div class="box-body">${escapeHtml(c.explanation)}</div>
                  </div>`
                  )
                  .join('')
              : '';

          const warningsHtml =
            topic.warnings?.length > 0
              ? topic.warnings
                  .map(
                    (w) => `
                  <div class="callout-box box-red">
                    <div class="box-label"><span class="dot dot-red"></span> WARNING / COMMON MISTAKE — ${escapeHtml(
                      w.title
                    )}</div>
                    <div class="box-body"><strong>Mistake:</strong> ${escapeHtml(w.mistake)}</div>
                    <div class="box-sub"><strong>Fix / Best Practice:</strong> ${escapeHtml(
                      w.correction
                    )}</div>
                  </div>`
                  )
                  .join('')
              : '';

          const stepsHtml =
            topic.stepByStep?.length > 0
              ? `<div class="section-card">
                  <div class="card-header-mini">Step-by-Step Walkthrough</div>
                  <div class="steps-wrap">
                    ${topic.stepByStep
                      .map(
                        (st, sIdx) => `
                      <div class="step-row">
                        <div class="step-num" style="background:${chColor};">${
                          st.stepNumber || sIdx + 1
                        }</div>
                        <div class="step-content">
                          <div class="step-title">${escapeHtml(st.title)}</div>
                          <div class="step-desc">${escapeHtml(st.description)}</div>
                        </div>
                      </div>`
                      )
                      .join('')}
                  </div>
                </div>`
              : '';

          const examplesHtml =
            topic.examples?.length > 0
              ? topic.examples
                  .map(
                    (ex) => `
                  <div class="callout-box box-green">
                    <div class="box-label"><span class="dot dot-green"></span> WORKED EXAMPLE — ${escapeHtml(
                      ex.title
                    )}</div>
                    <div class="box-body"><strong>Scenario:</strong> ${escapeHtml(
                      ex.problem
                    )}</div>
                    <div class="box-body" style="margin-top:4px;"><strong>Walkthrough:</strong> ${escapeHtml(
                      ex.walkthrough
                    )}</div>
                    ${
                      ex.takeaway
                        ? `<div class="box-sub"><strong>Takeaway:</strong> ${escapeHtml(
                            ex.takeaway
                          )}</div>`
                        : ''
                    }
                  </div>`
                  )
                  .join('')
              : '';

          const formulasHtml =
            topic.formulas?.length > 0
              ? topic.formulas
                  .map(
                    (f) => `
                  <div class="formula-card">
                    <div class="formula-title">${escapeHtml(f.name)}</div>
                    <div class="formula-expr">${escapeHtml(f.expression)}</div>
                    ${
                      f.variables?.length > 0
                        ? `<div class="formula-vars">${f.variables
                            .map(
                              (v) =>
                                `<span class="var-chip"><code>${escapeHtml(
                                  v.symbol
                                )}</code> = ${escapeHtml(v.meaning)}</span>`
                            )
                            .join('')}</div>`
                        : ''
                    }
                    ${
                      f.calculationExample
                        ? `<div class="formula-calc"><strong>Example Calculation:</strong> ${escapeHtml(
                            f.calculationExample
                          )}</div>`
                        : ''
                    }
                  </div>`
                  )
                  .join('')
              : '';

          const diagramsHtml =
            opts.includeDiagrams && topic.diagrams?.length > 0
              ? topic.diagrams
                  .map((diag) => {
                    const svg = renderDiagramToSvg(diag, theme);
                    if (!svg) return '';
                    return `
                      <div class="diagram-card">
                        <div class="diagram-head">
                          <span class="diagram-badge">${escapeHtml(
                            diag.type.replace('_', ' ').toUpperCase()
                          )}</span>
                          <span class="diagram-title">${escapeHtml(diag.title)}</span>
                        </div>
                        <div class="diagram-svg-wrap">${svg}</div>
                        ${
                          diag.caption
                            ? `<div class="diagram-caption">${escapeHtml(diag.caption)}</div>`
                            : ''
                        }
                      </div>`;
                  })
                  .join('')
              : '';

          const tablesHtml =
            topic.tables?.length > 0
              ? topic.tables
                  .map(
                    (tbl) => `
                  <div class="table-wrap">
                    <div class="table-title">${escapeHtml(tbl.title)}</div>
                    <table class="study-table">
                      <thead>
                        <tr>${(tbl.headers || [])
                          .map((h) => `<th>${escapeHtml(h)}</th>`)
                          .join('')}</tr>
                      </thead>
                      <tbody>
                        ${(tbl.rows || [])
                          .map(
                            (row) =>
                              `<tr>${row
                                .map((cell) => `<td>${escapeHtml(cell)}</td>`)
                                .join('')}</tr>`
                          )
                          .join('')}
                      </tbody>
                    </table>
                  </div>`
                  )
                  .join('')
              : '';

          const codeHtml =
            opts.includeCode && topic.codeBlocks?.length > 0
              ? topic.codeBlocks
                  .map((cb) => {
                    const lineCount = String(cb.code || '').split('\n').length;
                    const allowBreakClass = lineCount > 24 ? 'code-allow-break' : '';
                    return `
                      <div class="code-card ${allowBreakClass}">
                        <div class="code-topbar">
                          <div class="code-dots"><span></span><span></span><span></span></div>
                          <span class="code-title">${escapeHtml(
                            cb.title || 'Code Example'
                          )}</span>
                          <span class="code-lang">${escapeHtml(
                            (cb.language || 'code').toUpperCase()
                          )}</span>
                        </div>
                        <pre class="code-pre"><code class="hljs">${highlightCodeHtml(
                          cb.code,
                          cb.language
                        )}</code></pre>
                        ${
                          cb.commandOutput
                            ? `<div class="code-output">
                                <div class="output-label">OUTPUT</div>
                                <pre>${escapeHtml(cb.commandOutput)}</pre>
                              </div>`
                            : ''
                        }
                        ${
                          cb.explanation
                            ? `<div class="code-explain">${escapeHtml(cb.explanation)}</div>`
                            : ''
                        }
                      </div>`;
                  })
                  .join('')
              : '';

          const prosConsHtml =
            topic.advantagesDisadvantages &&
            (topic.advantagesDisadvantages.advantages?.length > 0 ||
              topic.advantagesDisadvantages.disadvantages?.length > 0)
              ? `<div class="pros-cons-grid">
                  <div class="pros-card">
                    <div class="pc-head pros-head">Advantages / Strengths</div>
                    <ul>${(topic.advantagesDisadvantages.advantages || [])
                      .map((a) => `<li>${escapeHtml(a)}</li>`)
                      .join('')}</ul>
                  </div>
                  <div class="cons-card">
                    <div class="pc-head cons-head">Disadvantages / Limitations</div>
                    <ul>${(topic.advantagesDisadvantages.disadvantages || [])
                      .map((d) => `<li>${escapeHtml(d)}</li>`)
                      .join('')}</ul>
                  </div>
                </div>`
              : '';

          return `
            <section class="topic-block">
              <div class="topic-header">
                <h3 class="topic-title">
                  <span class="topic-num" style="color:${chColor};">${ch.chapterNumber}.${
            tIdx + 1
          }</span>
                  ${escapeHtml(topic.title)}
                </h3>
                ${tsBadge(topic.timestamp)}
              </div>
              ${paragraphsHtml}
              ${definitionsHtml}
              ${conceptsHtml}
              ${keyPointsHtml}
              ${stepsHtml}
              ${diagramsHtml}
              ${formulasHtml}
              ${codeHtml}
              ${examplesHtml}
              ${tablesHtml}
              ${prosConsHtml}
              ${warningsHtml}
            </section>`;
        })
        .join('');

      const chSummaryHtml =
        ch.chapterSummary?.length > 0
          ? `<div class="chapter-summary-box" style="border-color:${chColor}; background:${theme.softBg};">
              <div class="cs-title" style="color:${chColor};">Chapter ${
              ch.chapterNumber
            } Key Summary</div>
              <ul>${ch.chapterSummary
                .map((s) => `<li>${escapeHtml(s)}</li>`)
                .join('')}</ul>
            </div>`
          : '';

      return `
        <article class="chapter-section">
          <div class="chapter-banner" style="background: linear-gradient(135deg, ${chColor} 0%, ${
        theme.primaryDark
      } 100%);">
            <div class="chapter-meta-row">
              <span class="chapter-pill">CHAPTER ${ch.chapterNumber}</span>
              ${
                opts.includeTimestamps
                  ? `<span class="chapter-time">${escapeHtml(
                      ch.startTimestamp
                    )} – ${escapeHtml(ch.endTimestamp)}</span>`
                  : ''
              }
            </div>
            <h2 class="chapter-title">${escapeHtml(ch.title)}</h2>
            ${ch.overview ? `<p class="chapter-overview">${escapeHtml(ch.overview)}</p>` : ''}
          </div>
          ${topicsHtml}
          ${chSummaryHtml}
        </article>`;
    })
    .join('');

  // Glossary
  const glossaryHtml =
    doc.keywordsGlossary?.length > 0
      ? `<section class="appendix-section">
          <div class="section-banner" style="background:${theme.headerGradient};">
            <h2>Important Keywords &amp; Glossary</h2>
          </div>
          <div class="table-wrap">
            <table class="study-table">
              <thead>
                <tr>
                  <th style="width:26%;">Term / Keyword</th>
                  <th>Meaning</th>
                  ${opts.includeTimestamps ? '<th style="width:14%;">Timestamp</th>' : ''}
                </tr>
              </thead>
              <tbody>
                ${doc.keywordsGlossary
                  .map(
                    (g) => `
                  <tr>
                    <td><strong>${escapeHtml(g.term)}</strong></td>
                    <td>${escapeHtml(g.meaning)}</td>
                    ${
                      opts.includeTimestamps
                        ? `<td><span class="ts-inline">${escapeHtml(g.timestamp)}</span></td>`
                        : ''
                    }
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>`
      : '';

  // Q&A
  const qaHtml =
    opts.includeQA && doc.questionsAndAnswers?.length > 0
      ? `<section class="appendix-section">
          <div class="section-banner" style="background:${theme.headerGradient};">
            <h2>Important Questions &amp; Answers</h2>
          </div>
          <div class="qa-list">
            ${doc.questionsAndAnswers
              .map(
                (qa, idx) => `
              <div class="qa-card">
                <div class="qa-q">
                  <span class="qa-num" style="background:${theme.primary};">Q${idx + 1}</span>
                  <span class="qa-q-text">${escapeHtml(qa.question)}</span>
                  <span class="qa-diff diff-${qa.difficulty.toLowerCase()}">${escapeHtml(
                  qa.difficulty
                )}</span>
                  ${tsBadge(qa.timestamp)}
                </div>
                <div class="qa-a"><strong>Answer:</strong> ${escapeHtml(qa.answer)}</div>
              </div>`
              )
              .join('')}
          </div>
        </section>`
      : '';

  // Revision Notes
  const revisionHtml =
    doc.revisionNotes?.length > 0
      ? `<section class="appendix-section">
          <div class="section-banner" style="background:${theme.headerGradient};">
            <h2>Quick Revision Sheet</h2>
          </div>
          <div class="revision-grid">
            ${doc.revisionNotes
              .map(
                (rev) => `
              <div class="revision-card">
                <div class="rev-title" style="color:${theme.primaryDark};">${escapeHtml(
                  rev.chapterTitle
                )}</div>
                <ul>${(rev.bulletPoints || [])
                  .map((b) => `<li>${escapeHtml(b)}</li>`)
                  .join('')}</ul>
                ${
                  rev.quickTip
                    ? `<div class="rev-tip"><strong>Quick Tip:</strong> ${escapeHtml(
                        rev.quickTip
                      )}</div>`
                    : ''
                }
              </div>`
              )
              .join('')}
          </div>
        </section>`
      : '';

  // Final Summary
  const finalSummaryHtml = `
    <section class="appendix-section">
      <div class="section-banner" style="background:${theme.headerGradient};">
        <h2>Final Summary &amp; Source Verification</h2>
      </div>
      <div class="callout-box box-blue">
        <div class="box-label"><span class="dot dot-blue"></span> KEY TAKEAWAYS</div>
        <ul class="box-list">
          ${(doc.finalSummary?.keyTakeaways || [])
            .map((t) => `<li>${escapeHtml(t)}</li>`)
            .join('')}
        </ul>
        ${
          doc.finalSummary?.conclusion
            ? `<div class="box-sub" style="margin-top:8px;">${escapeHtml(
                doc.finalSummary.conclusion
              )}</div>`
            : ''
        }
      </div>
      <div class="coverage-box">
        <div class="cov-title">Transcript Coverage &amp; Integrity Report</div>
        <div class="cov-grid">
          <div><strong>Covered Range:</strong> ${escapeHtml(doc.coverage.coveredTimeRange)}</div>
          <div><strong>Chunks Processed:</strong> ${doc.coverage.chunksCovered} / ${
    doc.coverage.totalChunksProcessed
  }</div>
          <div><strong>Caption Track:</strong> ${escapeHtml(
            doc.coverage.transcriptLanguage
          )}</div>
          <div><strong>Visual Material:</strong> ${escapeHtml(
            doc.coverage.visualNotes
          )}</div>
        </div>
        ${
          doc.coverage.warnings?.length > 0
            ? `<ul class="cov-warnings">${doc.coverage.warnings
                .map((w) => `<li>${escapeHtml(w)}</li>`)
                .join('')}</ul>`
            : ''
        }
      </div>
    </section>`;

  return `<!DOCTYPE html>
<html lang="${opts.language === 'Hindi' ? 'hi' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.bookTitle)}</title>
  <style>
    ${fontCss}

    @page {
      size: A4 portrait;
      margin: 16mm 13mm 17mm 13mm;
    }
    @page :first {
      margin: 8mm 8mm 8mm 8mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: ${forScreenPreview ? '#F1F5F9' : '#FFFFFF'};
      color: #1E293B;
      font-family: 'Plus Jakarta Sans', 'Noto Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif;
      font-size: 10.2pt;
      line-height: 1.56;
    }

    .book-root {
      width: 100%;
      max-width: ${forScreenPreview ? '210mm' : '100%'};
      margin: ${forScreenPreview ? '0 auto' : '0'};
      background: #FFFFFF;
      ${forScreenPreview ? 'padding: 12mm; box-shadow: 0 10px 35px rgba(15,23,42,0.12); border-radius: 12px;' : ''}
    }

    /* Cover Page */
    .cover-page {
      min-height: ${forScreenPreview ? 'auto' : '270mm'};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border-radius: 16px;
      border: 1.5px solid ${theme.borderTint};
      overflow: hidden;
      background: #FFFFFF;
      page-break-after: always;
      break-after: page;
    }
    .cover-hero {
      background: ${theme.coverGradient};
      color: #FFFFFF;
      padding: 28px 28px 26px 28px;
    }
    .cover-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 14px;
    }
    .cover-pill {
      display: inline-block;
      padding: 4px 11px;
      border-radius: 999px;
      font-size: 8.5pt;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      background: rgba(255,255,255,0.2);
      border: 1px solid rgba(255,255,255,0.35);
      color: #FFFFFF;
    }
    .cover-title {
      margin: 0 0 10px 0;
      font-size: 24pt;
      font-weight: 800;
      line-height: 1.22;
      letter-spacing: -0.02em;
    }
    .cover-subtitle {
      margin: 0;
      font-size: 11.5pt;
      font-weight: 500;
      opacity: 0.94;
      line-height: 1.45;
    }
    .cover-body {
      padding: 22px 26px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      flex: 1;
    }
    .video-meta-card {
      display: flex;
      gap: 16px;
      align-items: center;
      padding: 14px;
      border-radius: 12px;
      background: ${theme.softBg};
      border: 1.5px solid ${theme.borderTint};
    }
    .video-thumb {
      width: 160px;
      height: 90px;
      object-fit: cover;
      border-radius: 8px;
      flex-shrink: 0;
      border: 1px solid #CBD5E1;
    }
    .video-meta-info {
      min-width: 0;
      flex: 1;
    }
    .video-meta-info h4 {
      margin: 0 0 5px 0;
      font-size: 11pt;
      font-weight: 700;
      color: #0F172A;
    }
    .video-meta-row {
      font-size: 9.2pt;
      color: #475569;
      margin-bottom: 3px;
    }
    .video-source-link {
      color: ${theme.primary};
      font-size: 8.8pt;
      word-break: break-all;
      text-decoration: none;
      font-weight: 600;
    }
    .overview-card {
      padding: 14px 16px;
      border-radius: 12px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
    }
    .overview-card h4 {
      margin: 0 0 6px 0;
      font-size: 10pt;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: ${theme.primaryDark};
    }
    .overview-card p {
      margin: 0;
      font-size: 10pt;
      color: #334155;
    }
    .cover-stats-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
    }
    .stat-tile {
      padding: 10px 12px;
      border-radius: 10px;
      background: #FFFFFF;
      border: 1.5px solid #E2E8F0;
      text-align: center;
    }
    .stat-val {
      font-size: 14pt;
      font-weight: 800;
      color: ${theme.primary};
    }
    .stat-lbl {
      font-size: 8pt;
      font-weight: 600;
      color: #64748B;
      text-transform: uppercase;
    }
    .cover-footer {
      padding: 14px 26px;
      background: #F8FAFC;
      border-top: 1px solid #E2E8F0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8.8pt;
      color: #475569;
    }

    /* Table of Contents */
    .toc-page {
      page-break-after: always;
      break-after: page;
    }
    .section-banner {
      padding: 12px 18px;
      border-radius: 11px;
      color: #FFFFFF;
      margin-bottom: 14px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-banner h2 {
      margin: 0;
      font-size: 15pt;
      font-weight: 800;
      letter-spacing: -0.01em;
    }
    .toc-chapter {
      margin-bottom: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #E2E8F0;
      background: #FAFCFF;
      break-inside: avoid;
    }
    .toc-ch-head {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      color: #0F172A;
      margin-bottom: 5px;
    }
    .toc-ch-num {
      color: #FFFFFF;
      font-size: 8pt;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .toc-ch-title { flex: 1; font-size: 10.5pt; }
    .toc-ts { font-size: 8.5pt; color: #64748B; font-family: 'JetBrains Mono', monospace; }
    .toc-topics { padding-left: 12px; display: flex; flex-direction: column; gap: 3px; }
    .toc-topic-item {
      display: flex;
      justify-content: space-between;
      font-size: 9.2pt;
      color: #334155;
      border-bottom: 1px dashed #E2E8F0;
      padding-bottom: 2px;
    }
    .toc-topic-ts { font-size: 8.2pt; color: #64748B; font-family: 'JetBrains Mono', monospace; }

    /* Chapters & Topics */
    .chapter-section {
      margin-bottom: 20px;
    }
    .chapter-banner {
      padding: 16px 20px;
      border-radius: 14px;
      color: #FFFFFF;
      margin-bottom: 14px;
      break-inside: avoid;
      break-after: avoid;
      page-break-after: avoid;
    }
    .chapter-meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
    }
    .chapter-pill {
      font-size: 8pt;
      font-weight: 800;
      letter-spacing: 0.08em;
      background: rgba(255,255,255,0.22);
      padding: 3px 10px;
      border-radius: 999px;
    }
    .chapter-time {
      font-size: 8.5pt;
      font-family: 'JetBrains Mono', monospace;
      opacity: 0.92;
    }
    .chapter-title {
      margin: 0 0 6px 0;
      font-size: 16.5pt;
      font-weight: 800;
      line-height: 1.25;
    }
    .chapter-overview {
      margin: 0;
      font-size: 9.6pt;
      opacity: 0.94;
      line-height: 1.45;
    }

    .topic-block {
      margin-bottom: 18px;
      padding-bottom: 10px;
      border-bottom: 1px solid #E2E8F0;
    }
    .topic-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
      margin-bottom: 8px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .topic-title {
      margin: 0;
      font-size: 12.8pt;
      font-weight: 700;
      color: #0F172A;
      line-height: 1.3;
    }
    .topic-num { margin-right: 6px; font-weight: 800; }
    .ts-badge {
      display: inline-block;
      flex-shrink: 0;
      font-family: 'JetBrains Mono', monospace;
      font-size: 8pt;
      font-weight: 600;
      color: ${theme.primaryDark};
      background: ${theme.softBg};
      border: 1px solid ${theme.borderTint};
      padding: 2px 8px;
      border-radius: 999px;
    }
    .ts-inline {
      font-family: 'JetBrains Mono', monospace;
      font-size: 8.5pt;
      color: ${theme.primaryDark};
    }

    .prose-para {
      margin: 0 0 8px 0;
      color: #1E293B;
      text-align: left;
      overflow-wrap: anywhere;
    }
    .kw-mark {
      background: #FEF08A;
      color: #0F172A;
      padding: 0 4px;
      border-radius: 4px;
      font-weight: 600;
    }

    /* Callout Boxes */
    .callout-grid {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 8px 0;
    }
    .callout-box {
      padding: 11px 14px;
      border-radius: 10px;
      border-left: 4.5px solid;
      margin: 8px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .box-blue { background: #EFF6FF; border-color: #2563EB; border-top: 1px solid #DBEAFE; border-right: 1px solid #DBEAFE; border-bottom: 1px solid #DBEAFE; }
    .box-yellow { background: #FEFCE8; border-color: #D97706; border-top: 1px solid #FEF08A; border-right: 1px solid #FEF08A; border-bottom: 1px solid #FEF08A; }
    .box-green { background: #ECFDF5; border-color: #059669; border-top: 1px solid #A7F3D0; border-right: 1px solid #A7F3D0; border-bottom: 1px solid #A7F3D0; }
    .box-purple { background: #F5F3FF; border-color: #7C3AED; border-top: 1px solid #DDD6FE; border-right: 1px solid #DDD6FE; border-bottom: 1px solid #DDD6FE; }
    .box-red { background: #FEF2F2; border-color: #DC2626; border-top: 1px solid #FECACA; border-right: 1px solid #FECACA; border-bottom: 1px solid #FECACA; }

    .box-label {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 8.5pt;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      margin-bottom: 5px;
      color: #0F172A;
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
    .dot-blue { background: #2563EB; }
    .dot-yellow { background: #D97706; }
    .dot-green { background: #059669; }
    .dot-purple { background: #7C3AED; }
    .dot-red { background: #DC2626; }
    .box-body { font-size: 9.8pt; color: #1E293B; overflow-wrap: anywhere; }
    .box-sub { font-size: 9.2pt; color: #475569; margin-top: 5px; overflow-wrap: anywhere; }
    .box-list { margin: 4px 0 0 18px; padding: 0; }
    .box-list li { margin-bottom: 4px; }

    /* Step-by-step */
    .section-card {
      margin: 10px 0;
      padding: 12px 14px;
      border-radius: 11px;
      border: 1px solid #CBD5E1;
      background: #F8FAFC;
      break-inside: avoid;
    }
    .card-header-mini {
      font-size: 9pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: ${theme.primaryDark};
      margin-bottom: 8px;
    }
    .steps-wrap { display: flex; flex-direction: column; gap: 8px; }
    .step-row { display: flex; gap: 10px; align-items: flex-start; break-inside: avoid; }
    .step-num {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      color: #FFFFFF;
      font-size: 9pt;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .step-title { font-weight: 700; font-size: 9.8pt; color: #0F172A; }
    .step-desc { font-size: 9.4pt; color: #334155; }

    /* Formulas */
    .formula-card {
      margin: 10px 0;
      padding: 12px 14px;
      border-radius: 11px;
      background: #F8FAFC;
      border: 1.5px solid ${theme.borderTint};
      break-inside: avoid;
    }
    .formula-title {
      font-size: 9pt;
      font-weight: 700;
      color: ${theme.primaryDark};
      margin-bottom: 6px;
    }
    .formula-expr {
      font-family: 'JetBrains Mono', 'Noto Sans', monospace;
      font-size: 11pt;
      font-weight: 700;
      color: #0F172A;
      background: #FFFFFF;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid #E2E8F0;
      text-align: center;
      overflow-wrap: anywhere;
    }
    .formula-vars {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 7px;
    }
    .var-chip {
      font-size: 8.6pt;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      padding: 2px 8px;
      border-radius: 6px;
    }
    .formula-calc {
      margin-top: 7px;
      font-size: 9.2pt;
      color: #334155;
      background: #FFFFFF;
      padding: 6px 10px;
      border-radius: 6px;
    }

    /* Diagrams */
    .diagram-card {
      margin: 10px 0;
      padding: 12px;
      border-radius: 12px;
      border: 1.5px solid ${theme.borderTint};
      background: #FFFFFF;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .diagram-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    .diagram-badge {
      font-size: 7.5pt;
      font-weight: 800;
      color: #FFFFFF;
      background: ${theme.secondary};
      padding: 2px 8px;
      border-radius: 999px;
    }
    .diagram-title { font-weight: 700; font-size: 10pt; color: #0F172A; }
    .diagram-svg-wrap { width: 100%; overflow: hidden; }
    .diagram-caption {
      margin-top: 6px;
      font-size: 8.8pt;
      color: #475569;
      text-align: center;
      font-style: italic;
    }

    /* Tables */
    .table-wrap { margin: 10px 0; }
    .table-title {
      font-size: 9.5pt;
      font-weight: 700;
      color: ${theme.primaryDark};
      margin-bottom: 5px;
      break-after: avoid;
    }
    .study-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.2pt;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #CBD5E1;
    }
    .study-table thead { display: table-header-group; }
    .study-table tr { break-inside: avoid; page-break-inside: avoid; }
    .study-table th {
      background: ${theme.primary};
      color: #FFFFFF;
      text-align: left;
      padding: 7px 10px;
      font-weight: 700;
    }
    .study-table td {
      padding: 7px 10px;
      border-top: 1px solid #E2E8F0;
      vertical-align: top;
      overflow-wrap: anywhere;
    }
    .study-table tbody tr:nth-child(even) { background: #F8FAFC; }

    /* Code Blocks with Highlight.js */
    .code-card {
      margin: 10px 0;
      border-radius: 11px;
      overflow: hidden;
      border: 1px solid #1E293B;
      background: #0F172A;
      color: #E2E8F0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .code-card.code-allow-break {
      break-inside: auto;
      page-break-inside: auto;
    }
    .code-topbar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 12px;
      background: #1E293B;
      border-bottom: 1px solid #334155;
      break-after: avoid;
    }
    .code-dots { display: flex; gap: 5px; }
    .code-dots span { width: 8px; height: 8px; border-radius: 50%; background: #64748B; }
    .code-dots span:nth-child(1) { background: #EF4444; }
    .code-dots span:nth-child(2) { background: #F59E0B; }
    .code-dots span:nth-child(3) { background: #10B981; }
    .code-title { flex: 1; font-size: 8.8pt; font-weight: 600; color: #F1F5F9; }
    .code-lang {
      font-family: 'JetBrains Mono', monospace;
      font-size: 7.5pt;
      font-weight: 700;
      color: #38BDF8;
      background: rgba(56,189,248,0.12);
      padding: 2px 7px;
      border-radius: 5px;
    }
    .code-pre {
      margin: 0;
      padding: 11px 13px;
      font-family: 'JetBrains Mono', 'Noto Sans', monospace;
      font-size: 8.6pt;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
      overflow-wrap: anywhere;
      color: #E2E8F0;
    }
    .hljs-keyword, .hljs-selector-tag, .hljs-built_in { color: #C084FC; font-weight: 600; }
    .hljs-string, .hljs-attr { color: #86EFAC; }
    .hljs-number, .hljs-literal { color: #FDBA74; }
    .hljs-title, .hljs-function, .hljs-section { color: #60A5FA; font-weight: 600; }
    .hljs-comment { color: #94A3B8; font-style: italic; }
    .hljs-type, .hljs-class { color: #FDE047; }
    .code-output {
      background: #020617;
      border-top: 1px solid #334155;
      padding: 8px 13px;
    }
    .output-label { font-size: 7.5pt; font-weight: 700; color: #34D399; letter-spacing: 0.06em; margin-bottom: 3px; }
    .code-output pre {
      margin: 0;
      font-family: 'JetBrains Mono', monospace;
      font-size: 8.3pt;
      color: #A7F3D0;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .code-explain {
      padding: 8px 13px;
      background: #F8FAFC;
      color: #1E293B;
      font-size: 9pt;
      border-top: 1px solid #CBD5E1;
    }

    /* Pros & Cons */
    .pros-cons-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: 10px 0;
      break-inside: avoid;
    }
    .pros-card, .cons-card {
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 9.2pt;
    }
    .pros-card { background: #ECFDF5; border: 1px solid #A7F3D0; }
    .cons-card { background: #FFF1F2; border: 1px solid #FECDD3; }
    .pc-head { font-weight: 800; font-size: 8.8pt; text-transform: uppercase; margin-bottom: 5px; }
    .pros-head { color: #047857; }
    .cons-head { color: #BE123C; }
    .pros-card ul, .cons-card ul { margin: 0 0 0 16px; padding: 0; }

    /* Chapter Summary */
    .chapter-summary-box {
      padding: 12px 15px;
      border-radius: 11px;
      border: 1.5px solid;
      margin-top: 10px;
      break-inside: avoid;
    }
    .cs-title { font-size: 9.5pt; font-weight: 800; text-transform: uppercase; margin-bottom: 6px; }
    .chapter-summary-box ul { margin: 0 0 0 18px; padding: 0; }

    /* Appendices */
    .appendix-section { margin-top: 18px; page-break-before: auto; }
    .qa-list { display: flex; flex-direction: column; gap: 9px; }
    .qa-card {
      padding: 11px 13px;
      border-radius: 10px;
      border: 1px solid #CBD5E1;
      background: #FFFFFF;
      break-inside: avoid;
    }
    .qa-q { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
    .qa-num {
      color: #FFFFFF;
      font-size: 8pt;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 6px;
    }
    .qa-q-text { font-weight: 700; color: #0F172A; flex: 1; }
    .qa-diff {
      font-size: 7.5pt;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      text-transform: uppercase;
    }
    .diff-basic { background: #ECFDF5; color: #047857; }
    .diff-intermediate { background: #FEFCE8; color: #B45309; }
    .diff-advanced { background: #FFF1F2; color: #BE123C; }
    .qa-a { font-size: 9.5pt; color: #334155; }

    .revision-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
    }
    .revision-card {
      padding: 11px 14px;
      border-radius: 10px;
      border: 1px solid ${theme.borderTint};
      background: ${theme.softBg};
      break-inside: avoid;
    }
    .rev-title { font-weight: 800; font-size: 10.2pt; margin-bottom: 5px; }
    .revision-card ul { margin: 0 0 0 18px; padding: 0; font-size: 9.3pt; }
    .rev-tip { margin-top: 6px; font-size: 8.8pt; color: #334155; background: #FFFFFF; padding: 5px 8px; border-radius: 6px; }

    .coverage-box {
      margin-top: 12px;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid #CBD5E1;
      background: #F8FAFC;
      break-inside: avoid;
      font-size: 9pt;
    }
    .cov-title { font-weight: 800; color: #0F172A; margin-bottom: 6px; text-transform: uppercase; font-size: 8.5pt; }
    .cov-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; }
    .cov-warnings { margin: 8px 0 0 18px; padding: 0; color: #475569; font-size: 8.6pt; }
  </style>
</head>
<body>
  <div class="book-root">
    <section class="cover-page">
      <div class="cover-hero">
        <div class="cover-badges">
          <span class="cover-pill">Smart Video Notes AI</span>
          <span class="cover-pill">${escapeHtml(doc.subjectCategory)}</span>
          <span class="cover-pill">${escapeHtml(opts.language)} • ${
    opts.detailLevel === 'detailed' ? 'Detailed Study Book' : 'Revision Guide'
  }</span>
        </div>
        <h1 class="cover-title">${escapeHtml(doc.bookTitle)}</h1>
        <p class="cover-subtitle">${escapeHtml(doc.subtitle)}</p>
      </div>

      <div class="cover-body">
        <div class="video-meta-card">
          ${
            doc.video.thumbnailUrl
              ? `<img class="video-thumb" src="${escapeHtml(
                  doc.video.thumbnailUrl
                )}" alt="Video Thumbnail" />`
              : ''
          }
          <div class="video-meta-info">
            <h4>${escapeHtml(doc.video.title)}</h4>
            <div class="video-meta-row"><strong>Channel:</strong> ${escapeHtml(
              doc.video.channelName
            )} &nbsp;|&nbsp; <strong>Duration:</strong> ${escapeHtml(
    doc.video.durationFormatted
  )}</div>
            <a class="video-source-link" href="${escapeHtml(
              doc.video.url
            )}">${escapeHtml(doc.video.url)}</a>
          </div>
        </div>

        ${
          doc.executiveOverview
            ? `<div class="overview-card">
                <h4>Executive Study Overview</h4>
                <p>${escapeHtml(doc.executiveOverview)}</p>
              </div>`
            : ''
        }

        ${
          doc.visualInsights
            ? `<div class="callout-box box-purple" style="margin:0;">
                <div class="box-label"><span class="dot dot-purple"></span> VISUAL CONTEXT (THUMBNAIL)</div>
                <div class="box-body">${escapeHtml(doc.visualInsights)}</div>
              </div>`
            : ''
        }

        <div class="cover-stats-row">
          <div class="stat-tile">
            <div class="stat-val">${doc.chapters.length}</div>
            <div class="stat-lbl">Chapters</div>
          </div>
          <div class="stat-tile">
            <div class="stat-val">${doc.chapters.reduce(
              (s, c) => s + c.topics.length,
              0
            )}</div>
            <div class="stat-lbl">Topics</div>
          </div>
          <div class="stat-tile">
            <div class="stat-val">${doc.keywordsGlossary.length}</div>
            <div class="stat-lbl">Key Terms</div>
          </div>
          <div class="stat-tile">
            <div class="stat-val">${opts.includeQA ? doc.questionsAndAnswers.length : 0}</div>
            <div class="stat-lbl">Practice Q&amp;A</div>
          </div>
        </div>
      </div>

      <div class="cover-footer">
        <span>Theme: <strong>${escapeHtml(theme.name)}</strong></span>
        <span>Transcript: <strong>${escapeHtml(
          doc.coverage.transcriptLanguage
        )}</strong></span>
        <span>Generated: <strong>${escapeHtml(generatedDate)}</strong></span>
      </div>
    </section>

    <section class="toc-page">
      <div class="section-banner" style="background:${theme.headerGradient};">
        <h2>Table of Contents</h2>
      </div>
      ${tocRows}
    </section>

    ${chaptersHtml}
    ${glossaryHtml}
    ${qaHtml}
    ${revisionHtml}
    ${finalSummaryHtml}
  </div>
</body>
</html>`;
}
