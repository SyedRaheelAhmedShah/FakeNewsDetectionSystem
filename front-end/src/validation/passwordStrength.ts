import { appConfig } from '../config/app';

export type StrengthLevel = 'empty' | 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordStrength {
  /** 0 (empty) to 4 (strong). */
  score: 0 | 1 | 2 | 3 | 4;
  level: StrengthLevel;
}

const LEVELS: readonly StrengthLevel[] = ['empty', 'weak', 'fair', 'good', 'strong'];
const LONG_PASSWORD = 12;

/**
 * Advisory strength estimate. It guides the user but never blocks submission:
 * the only hard rules are the length limits in appConfig.limits.
 */
export function scorePassword(password: string, min: number = appConfig.limits.passwordMin): PasswordStrength {
  if (!password) return { score: 0, level: 'empty' };
  const checks = [
    password.length >= min,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password) || password.length >= LONG_PASSWORD,
  ];
  let score = checks.filter(Boolean).length;
  if (password.length < min) score = Math.min(score, 1);
  const bounded = Math.max(1, score) as 1 | 2 | 3 | 4;
  return { score: bounded, level: LEVELS[bounded] };
}
