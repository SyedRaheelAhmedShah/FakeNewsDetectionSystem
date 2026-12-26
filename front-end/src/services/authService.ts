/**
 * Real server auth against the FastAPI backend (backend/docs/auth_api.md).
 *
 * - Signup/login POST to /auth/signup and /auth/login; the returned access +
 *   refresh tokens are stored in the device keychain (authTokens.ts) —
 *   never AsyncStorage plaintext, and the password is never stored at all.
 * - There is NO OTP on signup: signup returns tokens and goes straight
 *   into the app. Password reset uses a 6-digit email code:
 *   /auth/forgot-password emails the code (only when SMTP is configured
 *   on the backend; otherwise the code is created but not delivered —
 *   the UI says so honestly), and /auth/reset-password takes email +
 *   code + new password. In explicit local-dev mode the backend may
 *   return `dev_reset_code`; the app passes it through in memory only
 *   so local testing works without SMTP. It is never stored or logged.
 * - Logout revokes the refresh token server-side, then clears local tokens.
 * - Change-password revokes ALL refresh tokens server-side (including this
 *   device's), so the caller must sign the user out afterwards.
 */
import { appConfig } from '../config/app';
import type { User, UserRole } from '../types/index';
import { apiGet, apiPatch, apiPost, ApiError, tokensFromResponse } from './api';
import { clearTokens, getCachedTokens, storeTokens } from './authTokens';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES: UserRole[] = ['user', 'admin', 'moderator', 'fact_checker'];
const AUTH_TIMEOUT_MS = 20000;

function cleanEmail(email: string): string {
  const clean = (email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(clean) || clean.length > appConfig.limits.emailMax) {
    throw new Error('Enter a valid email address.');
  }
  return clean;
}

function checkNewPassword(password: string): void {
  if (typeof password !== 'string'
      || password.length < appConfig.limits.passwordMin
      || password.length > appConfig.limits.passwordMax) {
    throw new Error(
      `Password must be ${appConfig.limits.passwordMin}-${appConfig.limits.passwordMax} characters.`,
    );
  }
}

interface BackendUser {
  id?: unknown;
  email?: unknown;
  display_name?: unknown;
  role?: unknown;
}

/** Map a backend user object to the app User. Exported for tests. */
export function userFromBackend(raw: unknown): User {
  const user = (raw ?? {}) as BackendUser;
  if (typeof user.email !== 'string' || !EMAIL_RE.test(user.email)) {
    throw new ApiError('validation', 'The backend returned an invalid account. Please sign in again.');
  }
  const name = typeof user.display_name === 'string' && user.display_name.trim()
    ? user.display_name.trim()
    : user.email.split('@')[0];
  return {
    id: typeof user.id === 'string' ? user.id : undefined,
    name,
    email: user.email,
    role: ROLES.includes(user.role as UserRole) ? (user.role as UserRole) : 'user',
  };
}

/** Store tokens from a signup/login response; return the user.
 *  Throws (honestly) if secure storage is unavailable — no fake session. */
async function acceptTokenResponse(data: unknown): Promise<User> {
  const tokens = tokensFromResponse(data);
  const user = userFromBackend((data as { user?: unknown })?.user);
  await storeTokens(tokens);
  return user;
}

/** POST /auth/login. 401 = bad credentials, 423 = temporarily locked;
 *  both surface with the backend's message via ApiError. */
export const login = async (email: string, password: string): Promise<User> => {
  const clean = cleanEmail(email);
  if (!password) throw new Error('Password is required.');
  const data = await apiPost<unknown>(
    '/auth/login',
    { email: clean, password },
    { authMode: 'none', timeoutMs: AUTH_TIMEOUT_MS },
  );
  return acceptTokenResponse(data);
};

/** POST /auth/signup. Returns the signed-in user (tokens already stored);
 *  409 duplicate email surfaces as ApiError status 409. */
export const signup = async (name: string, email: string, password: string): Promise<User> => {
  const cleanName = (name ?? '').trim();
  if (cleanName.length < appConfig.limits.nameMin || cleanName.length > appConfig.limits.nameMax) {
    throw new Error(`Name must be ${appConfig.limits.nameMin}-${appConfig.limits.nameMax} characters.`);
  }
  const clean = cleanEmail(email);
  checkNewPassword(password);
  const data = await apiPost<unknown>(
    '/auth/signup',
    { email: clean, password, display_name: cleanName },
    { authMode: 'none', timeoutMs: AUTH_TIMEOUT_MS },
  );
  return acceptTokenResponse(data);
};

/** GET /auth/me — validate the stored session against the server.
 *  The API client refreshes proactively / on 401 (idempotent GET). */
export const fetchCurrentUser = async (): Promise<User> => {
  const data = await apiGet<unknown>('/auth/me', { authMode: 'required', timeoutMs: AUTH_TIMEOUT_MS });
  return userFromBackend(data);
};

/** PATCH /auth/me — update the display name on the server account. */
export const updateProfileName = async (name: string): Promise<User> => {
  const cleanName = (name ?? '').trim();
  if (cleanName.length < appConfig.limits.nameMin || cleanName.length > appConfig.limits.nameMax) {
    throw new Error(`Name must be ${appConfig.limits.nameMin}-${appConfig.limits.nameMax} characters.`);
  }
  const data = await apiPatch<unknown>(
    '/auth/me',
    { display_name: cleanName },
    { authMode: 'required', timeoutMs: AUTH_TIMEOUT_MS },
  );
  return userFromBackend(data);
};

export interface PasswordResetRequest {
  message: string;
  /** Only present when the backend runs in explicit local-dev mode
   *  (AUTH_DEV_RETURN_RESET_TOKEN). In-memory only; never stored/logged. */
  devResetCode?: string;
}

/** POST /auth/forgot-password. Always a generic response (no account
 *  enumeration). A 6-digit code is emailed only if backend SMTP is set. */
export const requestPasswordReset = async (email: string): Promise<PasswordResetRequest> => {
  const clean = cleanEmail(email);
  const data = await apiPost<{ message?: unknown; dev_reset_code?: unknown }>(
    '/auth/forgot-password',
    { email: clean },
    { authMode: 'none', timeoutMs: AUTH_TIMEOUT_MS },
  );
  return {
    message: typeof data?.message === 'string' && data.message
      ? data.message
      : 'If an account exists for this email, a 6-digit password reset code has been sent.',
    devResetCode: typeof data?.dev_reset_code === 'string' && data.dev_reset_code
      ? data.dev_reset_code
      : undefined,
  };
};

/** POST /auth/reset-password with email + 6-digit code from the email. */
export const resetPassword = async (
  email: string,
  code: string,
  newPassword: string,
): Promise<void> => {
  const cleanCode = (code ?? '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Enter the 6-digit code from your email.');
  }
  checkNewPassword(newPassword);
  await apiPost<unknown>(
    '/auth/reset-password',
    { email: cleanEmail(email), code: cleanCode, new_password: newPassword },
    { authMode: 'none', timeoutMs: AUTH_TIMEOUT_MS },
  );
};

/** POST /auth/change-password. Revokes all refresh tokens server-side,
 *  including this device's — the caller signs the user out afterwards. */
export const changePassword = async (
  currentPassword: string,
  newPassword: string,
): Promise<void> => {
  if (!currentPassword) throw new Error('Enter your current password.');
  checkNewPassword(newPassword);
  await apiPost<unknown>(
    '/auth/change-password',
    { current_password: currentPassword, new_password: newPassword },
    { authMode: 'required', timeoutMs: AUTH_TIMEOUT_MS },
  );
};

/** POST /auth/delete-account. Current password required. Admin account
 *  is protected server-side. Caller clears the local session after. */
export const deleteAccount = async (currentPassword: string): Promise<void> => {
  if (!currentPassword) throw new Error('Enter your password.');
  await apiPost<unknown>(
    '/auth/delete-account',
    { current_password: currentPassword },
    { authMode: 'required', timeoutMs: AUTH_TIMEOUT_MS },
  );
};

/** POST /auth/logout (best effort) then clear local tokens. Local clearing
 *  always happens, even if the backend is unreachable. */
export const logoutFromServer = async (): Promise<void> => {
  const refreshToken = getCachedTokens()?.refreshToken;
  try {
    if (refreshToken) {
      await apiPost<unknown>(
        '/auth/logout',
        { refresh_token: refreshToken },
        { authMode: 'none', timeoutMs: 10000 },
      );
    }
  } catch { /* best effort: local session is cleared regardless */ }
  await clearTokens();
};

/** PATCH /auth/me/credentials — update own login email/password.
 *  Used by Admin to change the preset credentials. Current password
 *  is required. Password change revokes refresh tokens server-side. */
export const updateCredentials = async (
  currentPassword: string,
  newEmail?: string,
  newPassword?: string,
): Promise<User> => {
  if (!currentPassword) throw new Error('Enter your current password.');
  if (newPassword) checkNewPassword(newPassword);
  const data = await apiPatch<unknown>(
    '/auth/me/credentials',
    {
      current_password: currentPassword,
      ...(newEmail ? { new_email: cleanEmail(newEmail) } : {}),
      ...(newPassword ? { new_password: newPassword } : {}),
    },
    { authMode: 'required', timeoutMs: AUTH_TIMEOUT_MS },
  );
  return userFromBackend(data);
};

export interface AdminRecentUser {
  displayName: string;
  email: string;
  role: string;
  createdAt: string | null;
  lastLoginAt: string | null;
}

export interface AdminRecentReport {
  preview: string;
  verdict: string | null;
  createdAt: string | null;
}

/**
 * Admin Dashboard numbers from GET /admin/overview.
 * The three old fields (users/admins/reports) are always numbers.
 * Newer fields are null when the backend is an older build that does
 * not send them yet — the UI shows "—" then, never an invented count.
 */
export interface AdminOverview {
  users: number;
  admins: number;
  reports: number;
  totalUsers: number | null;
  normalUsers: number | null;
  activeToday: number | null;
  activeUsers7d: number | null;
  activeUsers30d: number | null;
  newUsers7d: number | null;
  guestDevices: number | null;
  guestSearches: number | null;
  totalReports: number | null;
  reportsToday: number | null;
  reports7d: number | null;
  verdicts: { real: number; fake: number; unverified: number } | null;
  recentUsers: AdminRecentUser[];
  recentReports: AdminRecentReport[];
}

/** GET /admin/overview — backend allows Admin role only. */
export const fetchAdminOverview = async (): Promise<AdminOverview> => {
  const data = await apiGet<Record<string, unknown>>(
    '/admin/overview', { authMode: 'required', timeoutMs: AUTH_TIMEOUT_MS });
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const numOrNull = (v: unknown) =>
    (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const strOrNull = (v: unknown) => (typeof v === 'string' && v ? v : null);

  const verdictsRaw = (data?.verdicts ?? null) as Record<string, unknown> | null;
  const recentUsersRaw = Array.isArray(data?.recent_users) ? data.recent_users : [];
  const recentReportsRaw = Array.isArray(data?.recent_reports) ? data.recent_reports : [];

  return {
    users: num(data?.users),
    admins: num(data?.admins),
    reports: num(data?.reports),
    totalUsers: numOrNull(data?.total_users),
    normalUsers: numOrNull(data?.normal_users),
    activeToday: numOrNull(data?.active_today),
    activeUsers7d: numOrNull(data?.active_users_7d),
    activeUsers30d: numOrNull(data?.active_users_30d),
    newUsers7d: numOrNull(data?.new_users_7d),
    guestDevices: numOrNull(data?.guest_devices),
    guestSearches: numOrNull(data?.guest_searches),
    totalReports: numOrNull(data?.total_reports),
    reportsToday: numOrNull(data?.reports_today),
    reports7d: numOrNull(data?.reports_7d),
    verdicts: verdictsRaw
      ? {
          real: num(verdictsRaw.real),
          fake: num(verdictsRaw.fake),
          unverified: num(verdictsRaw.unverified),
        }
      : null,
    recentUsers: recentUsersRaw.map((raw: any) => ({
      displayName: str(raw?.display_name),
      email: str(raw?.email),
      role: str(raw?.role) || 'user',
      createdAt: strOrNull(raw?.created_at),
      lastLoginAt: strOrNull(raw?.last_login_at),
    })),
    recentReports: recentReportsRaw.map((raw: any) => ({
      preview: str(raw?.preview),
      verdict: strOrNull(raw?.verdict),
      createdAt: strOrNull(raw?.created_at),
    })),
  };
};
