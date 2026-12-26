import fs from 'node:fs';
import puppeteer, { Browser } from 'puppeteer-core';
import { PDFDocument } from 'pdf-lib';
import { config, PDF_THEMES } from '../config.js';
import {
  GenerationOptions,
  LayoutValidationReport,
  StudyBookDocument,
} from '../types/notes.js';
import { buildStudyBookHtml } from './pdfTemplate.js';

let browserPromise: Promise<Browser> | null = null;

export function detectBrowserExecutable(): string | null {
  if (config.puppeteerExecutablePath && fs.existsSync(config.puppeteerExecutablePath)) {
    return config.puppeteerExecutablePath;
  }

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          ]
        : [
            '/usr/bin/google-chrome',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/usr/bin/microsoft-edge',
          ];

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function getBrowser(): Promise<Browser> {
  if (browserPromise) {
    try {
      const existing = await browserPromise;
      if (existing.connected) return existing;
    } catch {
      browserPromise = null;
    }
  }

  const executablePath = detectBrowserExecutable();
  if (!executablePath) {
    throw new Error(
      'No Chrome/Edge/Chromium executable found for PDF rendering. Set PUPPETEER_EXECUTABLE_PATH in .env.'
    );
  }

  browserPromise = puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--font-render-hinting=none',
    ],
  });

  return browserPromise;
}

export async function closePdfBrowser(): Promise<void> {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    browserPromise = null;
    if (b) await b.close().catch(() => {});
  }
}

function escapeHeaderHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface RenderedPdfOutput {
  pdfBuffer: Buffer;
  validation: LayoutValidationReport;
}

export async function renderStudyBookPdf(
  doc: StudyBookDocument,
  overrideOptions?: Partial<GenerationOptions>
): Promise<RenderedPdfOutput> {
  const opts: GenerationOptions = { ...doc.options, ...overrideOptions };
  const theme = PDF_THEMES[opts.themeId] || PDF_THEMES['ocean-indigo'];
  const html = buildStudyBookHtml(doc, opts, false);

  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Wait for embedded fonts + best-effort thumbnail load (max 3.5s)
    await page.evaluate(async () => {
      await document.fonts.ready;
      const imgs = Array.from(document.querySelectorAll('img'));
      await Promise.race([
        Promise.all(
          imgs.map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  img.addEventListener('load', () => res(), { once: true });
                  img.addEventListener('error', () => res(), { once: true });
                })
          )
        ),
        new Promise((res) => setTimeout(res, 3500)),
      ]);
    });

    // Layout validation inside DOM prior to PDF print
    const domCheck = await page.evaluate(() => {
      const overflowIssues: string[] = [];
      const brokenVisuals: string[] = [];
      const root = document.querySelector('.book-root');
      const maxRight = (root?.getBoundingClientRect().right || window.innerWidth) + 6;

      document.querySelectorAll('table, pre, svg, .callout-box').forEach((el, idx) => {
        const rect = el.getBoundingClientRect();
        if (rect.right > maxRight) {
          overflowIssues.push(
            `${el.tagName.toLowerCase()}#${idx + 1} overflows right margin (${Math.round(
              rect.right - maxRight
            )}px)`
          );
        }
      });

      document.querySelectorAll('svg').forEach((svg, idx) => {
        const rect = svg.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) {
          brokenVisuals.push(`SVG diagram #${idx + 1} rendered with zero/tiny dimensions`);
        }
      });

      const loadedFamilies = new Set<string>();
      document.fonts.forEach((f) => {
        if (f.status === 'loaded') {
          loadedFamilies.add(f.family.replace(/['"]/g, ''));
        }
      });

      return {
        overflowIssues: overflowIssues.slice(0, 10),
        brokenVisuals,
        loadedFamilies: Array.from(loadedFamilies),
      };
    });

    const shortTitle = escapeHeaderHtml(
      doc.bookTitle.length > 65 ? `${doc.bookTitle.slice(0, 62)}...` : doc.bookTitle
    );

    const rawPdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      preferCSSPageSize: true,
      headerTemplate: `
        <div style="width:100%; font-size:7.5pt; font-family:sans-serif; color:#64748B; padding:0 13mm; display:flex; justify-content:space-between; align-items:center; border-bottom:0.5pt solid #E2E8F0; padding-bottom:3px;">
          <span style="font-weight:700; color:${theme.primaryDark};">${shortTitle}</span>
          <span>Smart Video Notes AI</span>
        </div>`,
      footerTemplate: `
        <div style="width:100%; font-size:7.5pt; font-family:sans-serif; color:#64748B; padding:0 13mm; display:flex; justify-content:space-between; align-items:center; border-top:0.5pt solid #E2E8F0; padding-top:3px;">
          <span>Source: youtube.com/watch?v=${escapeHeaderHtml(doc.video.videoId)}</span>
          <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
        </div>`,
    });

    // Optimize PDF structure & inspect page count via pdf-lib
    const pdfDoc = await PDFDocument.load(rawPdf);
    pdfDoc.setTitle(doc.bookTitle);
    pdfDoc.setAuthor(`Smart Video Notes AI (${doc.video.channelName})`);
    pdfDoc.setSubject(doc.subtitle);
    pdfDoc.setCreator('Smart Video Notes AI');
    pdfDoc.setProducer('Puppeteer + pdf-lib');

    const optimizedBytes = await pdfDoc.save({ useObjectStreams: true });
    const pdfBuffer = Buffer.from(optimizedBytes);
    const pageCount = pdfDoc.getPageCount();

    const requiredFonts = ['Plus Jakarta Sans', 'JetBrains Mono'];
    if (opts.language === 'Hindi') requiredFonts.push('Noto Sans Devanagari');
    const missingFonts = requiredFonts.filter(
      (f) => !domCheck.loadedFamilies.some((loaded) => loaded.includes(f))
    );

    const validation: LayoutValidationReport = {
      passed:
        pageCount >= 2 &&
        pdfBuffer.length > 0 &&
        domCheck.overflowIssues.length === 0 &&
        domCheck.brokenVisuals.length === 0,
      pageCount,
      fileSizeBytes: pdfBuffer.length,
      overflowIssues: domCheck.overflowIssues,
      missingFonts,
      brokenVisuals: domCheck.brokenVisuals,
      checkedAt: new Date().toISOString(),
    };

    return { pdfBuffer, validation };
  } finally {
    await page.close().catch(() => {});
  }
}
