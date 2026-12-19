import { Weights } from '../types/index';

export const LANGUAGES = [
  { label: 'English', code: 'en' },
  { label: 'Urdu', code: 'ur' },
  { label: 'Arabic', code: 'ar' },
  { label: 'Hindi', code: 'hi' },
  { label: 'French', code: 'fr' },
  { label: 'German', code: 'de' },
  { label: 'Spanish', code: 'es' },
];

export const DEFAULT_WEIGHTS: Weights = { source: 35, factdb: 30, linguistic: 20, clickbait: 15 };

export const SIGNAL_LABELS: Record<keyof Weights, string> = {
  source: 'Source credibility',
  factdb: 'Fact-check database',
  linguistic: 'Linguistic neutrality',
  clickbait: 'Clickbait detection',
};
