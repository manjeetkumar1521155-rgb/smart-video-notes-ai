import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config, detectConfiguredAiProvider } from './config.js';
import { createApiRouter } from './routes/api.js';
import { closePdfBrowser, detectBrowserExecutable } from './services/pdfService.js';

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);

app.use(
  cors({
    origin: config.frontendOrigin,
    exposedHeaders: ['X-Layout-Validation', 'Content-Disposition'],
  })
);

app.use(express.json({ limit: '5mb' }));

app.use('/api', createApiRouter());

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: err.message || 'Internal server error',
    });
  }
);

const server = app.listen(config.port, () => {
  const ai = detectConfiguredAiProvider();
  const browser = detectBrowserExecutable();
  console.log(`\nSmart Video Notes AI Backend running at http://localhost:${config.port}`);
  console.log(`  AI Provider : ${ai ? ai.toUpperCase() : 'NOT CONFIGURED (set GEMINI_API_KEY or OPENAI_API_KEY)'}`);
  console.log(`  PDF Engine  : ${browser ? browser : 'NOT FOUND (set PUPPETEER_EXECUTABLE_PATH)'}\n`);
});

process.on('SIGINT', async () => {
  await closePdfBrowser();
  server.close(() => process.exit(0));
});
process.on('SIGTERM', async () => {
  await closePdfBrowser();
  server.close(() => process.exit(0));
});
