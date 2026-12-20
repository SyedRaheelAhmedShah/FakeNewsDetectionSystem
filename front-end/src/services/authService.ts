/**
 * LOCAL-PROFILE auth. The FastAPI backend has no auth endpoints, so there is
 * no server account: signup/login/OTP/password-reset operate entirely on
 * this device and the UI must say so (config.LOCAL_AUTH / USE_MOCK).
 *
 * Honesty/security notes:
 * - The password is validated for length only and is NEVER stored (not even
 *   hashed — an unsalted fast hash in AsyncStorage would be fake security)
 *   and never sent anywhere. It is a profile gate, not account security:
 *   anyone with the unlocked phone can open the local profile.
 * - Only the profile name + email are remembered locally (see
 *   sessionStorage.ts) so login can greet the user by their signup name.
 * - OTP: no email is sent. In local mode any 6 digits are accepted, and the
 *   OTP screen labels this as a preview. requestPasswordReset/resendOtp are
 *   no-ops for the same reason; resetPassword only validates the new
 *   password's length because there is no stored credential to change.
 */
import { appConfig } from '../config/app';
import { LOCAL_AUTH } from '../config/index';
import type { User } from '../types/index';
import { getStorage } from './sessionStorage';

const PROFILE_KEY = '@vericheck/local-profile/v1';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireLocalAuth(): void {
  if (!LOCAL_AUTH) {
    throw new Error('Server accounts are not available: the VeriCheck backend has no auth endpoints.');
  }
}

function cleanEmail(email: string): string {
  const clean = (email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(clean) || clean.length > appConfig.limits.emailMax) {
    throw new Error('Enter a valid email address.');
  }
  return clean;
}

function checkPassword(password: string): void {
  if (typeof password !== 'string'
      || password.length < appConfig.limits.passwordMin
      || password.length > appConfig.limits.passwordMax) {
    throw new Error(`Password must be ${appConfig.limits.passwordMin}-${appConfig.limits.passwordMax} characters.`);
  }
}

const derivedName = (email: string): string => email.split('@')[0] || 'User';

async function rememberProfile(name: string, email: string): Promise<void> {
  try {
    const storage = await getStorage();
    await storage.setItem(PROFILE_KEY, JSON.stringify({ name, email }));
  } catch { /* profile name is a convenience only */ }
}

async function rememberedName(email: string): Promise<string | null> {
  try {
    const storage = await getStorage();
    const raw = await storage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { name?: unknown; email?: unknown };
    return saved.email === email && typeof saved.name === 'string' && saved.name.trim()
      ? saved.name : null;
  } catch {
    return null;
  }
}

/** Local login: validates input shape only; no server check exists. */
export const login = async (email: string, password: string): Promise<User> => {
  requireLocalAuth();
  const clean = cleanEmail(email);
  checkPassword(password);
  const name = (await rememberedName(clean)) ?? derivedName(clean);
  return { role: 'user', name, email: clean };
};

/** Local signup: remembers name+email on this device; stores no password. */
export const signup = async (name: string, email: string, password: string): Promise<void> => {
  requireLocalAuth();
  const cleanName = (name ?? '').trim();
  if (cleanName.length < appConfig.limits.nameMin || cleanName.length > appConfig.limits.nameMax) {
    throw new Error(`Name must be ${appConfig.limits.nameMin}-${appConfig.limits.nameMax} characters.`);
  }
  const clean = cleanEmail(email);
  checkPassword(password);
  await rememberProfile(cleanName, clean);
};

/** No email is sent in local mode; the OTP screen must label this. */
export const requestPasswordReset = async (email: string): Promise<void> => {
  requireLocalAuth();
  cleanEmail(email);
};

/** Local demo OTP: any 6 digits. No code was emailed. */
export const verifyOtp = async (email: string, code: string, name?: string): Promise<User> => {
  requireLocalAuth();
  const clean = cleanEmail(email);
  if (!new RegExp(`^\\d{${appConfig.limits.otpDigits}}$`).test(code ?? '')) {
    throw new Error(`Enter the ${appConfig.limits.otpDigits}-digit code.`);
  }
  const profileName = name?.trim() || (await rememberedName(clean)) || derivedName(clean);
  await rememberProfile(profileName, clean);
  return { role: 'user', name: profileName, email: clean };
};

/** No email is sent in local mode. */
export const resendOtp = async (email: string): Promise<void> => {
  requireLocalAuth();
  cleanEmail(email);
};

/** Local reset: nothing stored to change; validates the new password only. */
export const resetPassword = async (email: string, newPassword: string): Promise<void> => {
  requireLocalAuth();
  cleanEmail(email);
  checkPassword(newPassword);
};

/** Local change: current password cannot be checked (never stored). */
export const changePassword = async (_currentPassword: string, newPassword: string): Promise<void> => {
  requireLocalAuth();
  checkPassword(newPassword);
};
