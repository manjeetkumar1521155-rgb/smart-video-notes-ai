import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { PdfThemeId } from './types/notes.js';

// Load .env from project root or backend folder
const rootEnv = path.resolve(process.cwd(), '../.env');
const localEnv = path.resolve(process.cwd(), '.env');
if (fs.existsSync(rootEnv)) dotenv.config({ path: rootEnv });
if (fs.existsSync(localEnv)) dotenv.config({ path: localEnv, override: true });

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  aiProvider: (process.env.AI_PROVIDER || 'auto') as 'gemini' | 'openai' | 'auto',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  openaiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
  youtubeApiKey: process.env.YOUTUBE_API_KEY?.trim() || '',
  puppeteerExecutablePath: process.env.PUPPETEER_EXECUTABLE_PATH?.trim() || '',
  maxVideoDurationSeconds: Number(process.env.MAX_VIDEO_DURATION_SECONDS || 10800), // 3 hours
  maxChunkWords: Number(process.env.MAX_CHUNK_WORDS || 2400),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  rateLimitMaxGenerate: Number(process.env.RATE_LIMIT_MAX_GENERATE || 20),
  rateLimitMaxInspect: Number(process.env.RATE_LIMIT_MAX_INSPECT || 60),
};

export interface PdfThemePalette {
  id: PdfThemeId;
  name: string;
  description: string;
  primary: string;
  primaryDark: string;
  secondary: string;
  accent: string;
  coverGradient: string;
  headerGradient: string;
  softBg: string;
  borderTint: string;
  chapterColors: string[];
}

export const PDF_THEMES: Record<PdfThemeId, PdfThemePalette> = {
  'ocean-indigo': {
    id: 'ocean-indigo',
    name: 'Ocean Indigo',
    description: 'Vibrant academic blue & teal with crisp colorful study callouts',
    primary: '#2563EB',
    primaryDark: '#1E3A8A',
    secondary: '#0D9488',
    accent: '#7C3AED',
    coverGradient: 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 50%, #0D9488 100%)',
    headerGradient: 'linear-gradient(90deg, #1D4ED8 0%, #0284C7 55%, #0D9488 100%)',
    softBg: '#EFF6FF',
    borderTint: '#BFDBFE',
    chapterColors: ['#2563EB', '#0D9488', '#7C3AED', '#D97706', '#059669', '#DC2626'],
  },
  'emerald-scholar': {
    id: 'emerald-scholar',
    name: 'Emerald Scholar',
    description: 'Fresh forest green & cobalt study guide palette',
    primary: '#059669',
    primaryDark: '#064E3B',
    secondary: '#0284C7',
    accent: '#D97706',
    coverGradient: 'linear-gradient(135deg, #064E3B 0%, #059669 52%, #0284C7 100%)',
    headerGradient: 'linear-gradient(90deg, #047857 0%, #059669 50%, #0284C7 100%)',
    softBg: '#ECFDF5',
    borderTint: '#A7F3D0',
    chapterColors: ['#059669', '#0284C7', '#7C3AED', '#D97706', '#E11D48', '#2563EB'],
  },
  'sunset-coral': {
    id: 'sunset-coral',
    name: 'Sunset Coral',
    description: 'Warm coral, amber & plum editorial textbook palette',
    primary: '#E11D48',
    primaryDark: '#881337',
    secondary: '#EA580C',
    accent: '#7C3AED',
    coverGradient: 'linear-gradient(135deg, #881337 0%, #E11D48 52%, #EA580C 100%)',
    headerGradient: 'linear-gradient(90deg, #BE123C 0%, #E11D48 55%, #EA580C 100%)',
    softBg: '#FFF1F2',
    borderTint: '#FECDD3',
    chapterColors: ['#E11D48', '#EA580C', '#7C3AED', '#0284C7', '#059669', '#D97706'],
  },
  'royal-violet': {
    id: 'royal-violet',
    name: 'Royal Violet',
    description: 'Rich violet, magenta & sapphire lecture handbook palette',
    primary: '#7C3AED',
    primaryDark: '#4C1D95',
    secondary: '#DB2777',
    accent: '#2563EB',
    coverGradient: 'linear-gradient(135deg, #3B0764 0%, #7C3AED 50%, #2563EB 100%)',
    headerGradient: 'linear-gradient(90deg, #6D28D9 0%, #7C3AED 50%, #2563EB 100%)',
    softBg: '#F5F3FF',
    borderTint: '#DDD6FE',
    chapterColors: ['#7C3AED', '#2563EB', '#DB2777', '#0D9488', '#D97706', '#059669'],
  },
};

export function detectConfiguredAiProvider(): 'gemini' | 'openai' | null {
  if (config.aiProvider === 'gemini') return config.geminiApiKey ? 'gemini' : null;
  if (config.aiProvider === 'openai') return config.openaiApiKey ? 'openai' : null;
  if (config.geminiApiKey) return 'gemini';
  if (config.openaiApiKey) return 'openai';
  return null;
}
