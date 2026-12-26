/**
 * Typed client for the Discuss v2 backend contract
 * (docs/discuss_backend_contract.md). The backend implements these endpoints
 * next phase; until then every call fails with ApiError and the UI shows a
 * clear "backend update pending" state — nothing is faked locally.
 *
 * Identity: the API client sends the Bearer access token when signed in
 * (real server account), plus a stable per-device id + display name headers
 * the discuss contract uses for anonymous/legacy identity. The backend must
 * prefer the authenticated user and never trust client-supplied identity
 * for moderation decisions. No API keys are sent from the app.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  CoarseLocation, CommentSort, DiscussComment, DiscussLanguage,
  NearbySummary, TranslationResult,
} from '../types/discuss';
import { apiDelete, apiGet, apiPost, ApiError, RequestOptions } from './api';
import {
  mapChatReply, mapComment, mapComments, mapNearbySummary, mapTranslation,
  validateCommentText, DiscussChatReply,
} from './discuss';

export type { DiscussChatReply };

const DEVICE_ID_KEY = '@vericheck/discuss-device-id/v1';
let cachedDeviceId: string | null = null;

async function deviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    const saved = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (saved) {
      cachedDeviceId = saved;
      return saved;
    }
  } catch { /* fall through to generating one */ }
  const generated = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  cachedDeviceId = generated;
  try {
    await AsyncStorage.setItem(DEVICE_ID_KEY, generated);
  } catch { /* in-memory id still works for this session */ }
  return generated;
}

export interface DiscussIdentity {
  displayName: string;
}

async function identityHeaders(identity: DiscussIdentity): Promise<Record<string, string>> {
  return {
    'X-VeriCheck-Device-Id': await deviceId(),
    'X-VeriCheck-Display-Name': identity.displayName.slice(0, 60),
  };
}

const enc = encodeURIComponent;
const TIMEOUTS = { chat: 60000, comments: 20000, write: 20000, translate: 30000 } as const;

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function discussChat(
  reportId: string,
  message: string,
  language: DiscussLanguage,
  identity: DiscussIdentity,
  opts?: RequestOptions & { history?: ChatHistoryTurn[] },
): Promise<DiscussChatReply> {
  const clean = message.trim();
  if (!clean) throw new ApiError('validation', 'Write a question first.');
  const { history, ...rest } = opts ?? {};
  const data = await apiPost<unknown>(
    `/discuss/${enc(reportId)}/chat`,
    { message: clean.slice(0, 2000), language, history: (history ?? []).slice(-10) },
    { timeoutMs: TIMEOUTS.chat, headers: await identityHeaders(identity), ...rest },
  );
  return mapChatReply(data);
}

export async function sendChatFeedback(
  reportId: string,
  messageId: string | null,
  helpful: boolean,
  identity: DiscussIdentity,
  opts?: RequestOptions,
): Promise<void> {
  await apiPost<unknown>(
    `/discuss/${enc(reportId)}/chat/feedback`,
    { message_id: messageId, helpful },
    { timeoutMs: TIMEOUTS.write, headers: await identityHeaders(identity), ...opts },
  );
}

export interface NearbyQuery {
  radiusKm: number;
  location: CoarseLocation;
  sort: CommentSort;
  limit?: number;
}

export async function getNearbyComments(
  reportId: string,
  query: NearbyQuery,
  identity: DiscussIdentity,
  opts?: RequestOptions,
): Promise<DiscussComment[]> {
  const data = await apiGet<unknown>(`/discuss/${enc(reportId)}/comments`, {
    timeoutMs: TIMEOUTS.comments,
    headers: await identityHeaders(identity),
    params: {
      radius_km: query.radiusKm,
      lat: query.location.lat,
      lng: query.location.lng,
      sort: query.sort,
      limit: Math.min(Math.max(query.limit ?? 50, 1), 100),
    },
    ...opts,
  });
  return mapComments(data);
}

export async function getNearbySummary(
  reportId: string,
  radiusKm: number,
  location: CoarseLocation,
  identity: DiscussIdentity,
  opts?: RequestOptions,
): Promise<NearbySummary> {
  const data = await apiGet<unknown>(`/discuss/${enc(reportId)}/nearby-summary`, {
    timeoutMs: TIMEOUTS.comments,
    headers: await identityHeaders(identity),
    params: { radius_km: radiusKm, lat: location.lat, lng: location.lng },
    ...opts,
  });
  return mapNearbySummary(data, reportId, radiusKm);
}

export interface PostCommentInput {
  text: string;
  language: DiscussLanguage;
  location: CoarseLocation;
}

export async function postComment(
  reportId: string,
  input: PostCommentInput,
  identity: DiscussIdentity,
  opts?: RequestOptions,
): Promise<DiscussComment> {
  const problem = validateCommentText(input.text);
  if (problem) throw new ApiError('validation', problem);
  const data = await apiPost<unknown>(
    `/discuss/${enc(reportId)}/comments`,
    {
      text: input.text.trim(),
      language: input.language,
      location: {
        lat: input.location.lat,
        lng: input.location.lng,
        area_label: input.location.areaLabel,
      },
    },
    { timeoutMs: TIMEOUTS.write, headers: await identityHeaders(identity), ...opts },
  );
  const comment = mapComment(data);
  if (!comment) throw new ApiError('validation', 'Backend returned an invalid comment.');
  return comment;
}

export async function postReply(
  commentId: string,
  input: PostCommentInput,
  identity: DiscussIdentity,
  opts?: RequestOptions,
): Promise<DiscussComment> {
  const problem = validateCommentText(input.text);
  if (problem) throw new ApiError('validation', problem);
  const data = await apiPost<unknown>(
    `/discuss/comments/${enc(commentId)}/replies`,
    {
      text: input.text.trim(),
      language: input.language,
      location: {
        lat: input.location.lat,
        lng: input.location.lng,
        area_label: input.location.areaLabel,
      },
    },
    { timeoutMs: TIMEOUTS.write, headers: await identityHeaders(identity), ...opts },
  );
  const comment = mapComment(data);
  if (!comment) throw new ApiError('validation', 'Backend returned an invalid reply.');
  return comment;
}

export async function likeComment(
  commentId: string,
  liked: boolean,
  identity: DiscussIdentity,
  opts?: RequestOptions,
): Promise<{ likeCount: number; likedByMe: boolean }> {
  const data = await apiPost<{ like_count?: unknown; liked_by_me?: unknown }>(
    `/discuss/comments/${enc(commentId)}/like`,
    { liked },
    { timeoutMs: TIMEOUTS.write, headers: await identityHeaders(identity), ...opts },
  );
  return {
    likeCount: typeof data?.like_count === 'number' ? data.like_count : 0,
    likedByMe: data?.liked_by_me === true,
  };
}

export type ReportReason = 'spam' | 'abuse' | 'misinformation' | 'other';

export async function reportComment(
  commentId: string,
  reason: ReportReason,
  identity: DiscussIdentity,
  opts?: RequestOptions,
): Promise<void> {
  await apiPost<unknown>(
    `/discuss/comments/${enc(commentId)}/report`,
    { reason },
    { timeoutMs: TIMEOUTS.write, headers: await identityHeaders(identity), ...opts },
  );
}

export async function deleteComment(
  commentId: string,
  identity: DiscussIdentity,
  opts?: RequestOptions,
): Promise<void> {
  await apiDelete<unknown>(`/discuss/comments/${enc(commentId)}`, {
    timeoutMs: TIMEOUTS.write,
    headers: await identityHeaders(identity),
    ...opts,
  });
}

export async function translateText(
  text: string,
  targetLanguage: DiscussLanguage,
  identity: DiscussIdentity,
  opts?: RequestOptions & { sourceLanguage?: DiscussLanguage },
): Promise<TranslationResult> {
  const { sourceLanguage, ...rest } = opts ?? {};
  const data = await apiPost<unknown>(
    '/translate',
    {
      text: text.slice(0, 2000),
      source_language: sourceLanguage ?? 'auto',
      target_language: targetLanguage,
    },
    { timeoutMs: TIMEOUTS.translate, headers: await identityHeaders(identity), ...rest },
  );
  return mapTranslation(data);
}
