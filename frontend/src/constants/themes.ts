import { PdfThemeId } from '../types/notes';

export interface ThemeOption {
  id: PdfThemeId;
  name: string;
  description: string;
  primary: string;
  secondary: string;
  gradient: string;
}

export const PDF_THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ocean-indigo',
    name: 'Ocean Indigo',
    description: 'Academic blue & teal callouts',
    primary: '#2563EB',
    secondary: '#0D9488',
    gradient: 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 55%, #0D9488 100%)',
  },
  {
    id: 'emerald-scholar',
    name: 'Emerald Scholar',
    description: 'Forest green & cobalt palette',
    primary: '#059669',
    secondary: '#0284C7',
    gradient: 'linear-gradient(135deg, #064E3B 0%, #059669 55%, #0284C7 100%)',
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral',
    description: 'Vibrant coral & warm amber',
    primary: '#E11D48',
    secondary: '#EA580C',
    gradient: 'linear-gradient(135deg, #881337 0%, #E11D48 55%, #EA580C 100%)',
  },
  {
    id: 'royal-violet',
    name: 'Royal Violet',
    description: 'Rich violet & sapphire guide',
    primary: '#7C3AED',
    secondary: '#DB2777',
    gradient: 'linear-gradient(135deg, #3B0764 0%, #7C3AED 55%, #2563EB 100%)',
  },
];
