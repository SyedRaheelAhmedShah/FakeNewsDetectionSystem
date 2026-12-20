/**
 * Routes a scanner submission to the right real backend endpoint:
 *   file attached        -> POST /verify/file (extract + verify)
 *   text is a single URL -> POST /verify/url  (fetch + extract + verify)
 *   otherwise            -> POST /verify      (text verification)
 * If both a file and text are given the file wins (the backend file endpoint
 * takes no accompanying text). Errors are ApiError with readable messages;
 * nothing here falls back to demo data.
 */
import { appConfig } from '../config/app';
import type { Analysis, PickedFile, Weights } from '../types';
import { verifyFileClaim, verifyText, verifyUrlClaim, VerifyOptions } from './verificationService';

export type { VerifyOptions, VerifyStage } from './verificationService';

/** Extensions the backend extractor actually supports (extraction/core.py). */
export const SUPPORTED_FILE_EXTENSIONS = [
  'txt', 'md', 'markdown', 'csv', 'log', 'text', 'html', 'htm', 'xhtml',
  'pdf', 'docx',
  'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'tif', 'webp',
  'mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac', 'opus',
  'mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v',
] as const;

const SUPPORTED_RE = new RegExp(`\\.(${SUPPORTED_FILE_EXTENSIONS.join('|')})$`, 'i');

/**
 * Validate a picked file against backend limits before upload.
 * Size limit is the backend's 10 MiB (MAX_UPLOAD_BYTES). An unknown size is
 * allowed through — the backend still enforces the limit with HTTP 413.
 */
export function validateFile(file: PickedFile): PickedFile {
  if (!file?.name || !file?.uri) {
    throw new Error('Select a file first.');
  }
  if (!SUPPORTED_RE.test(file.name)) {
    throw new Error(
      'Unsupported file format. Supported: text (txt/md/csv/html), PDF, DOCX, '
      + 'images (png/jpg/gif/webp), audio (mp3/wav/m4a) and video (mp4/mov/webm). '
      + 'Note .doc, .rtf and .heic are not supported by the backend extractor.',
    );
  }
  if (typeof file.size === 'number' && Number.isFinite(file.size)) {
    if (file.size <= 0) throw new Error('That file is empty. Select a non-empty file.');
    if (file.size > appConfig.limits.fileBytes) {
      throw new Error(
        `That file is ${(file.size / (1024 * 1024)).toFixed(1)} MiB — the backend limit is 10 MiB. `
        + 'Choose a smaller file.',
      );
    }
  }
  return { ...file };
}

/** True when the whole input is one http(s) URL (so it is verified as a page,
 *  not as claim text that merely contains a link). */
export const isUrlInput = (text: string): boolean => /^https?:\/\/[^\s]+$/i.test(text.trim());

export async function submitClaim(
  text: string,
  weights: Weights,
  category: string,
  file?: PickedFile,
  opts?: VerifyOptions,
): Promise<Analysis> {
  const clean = (text ?? '').trim();
  let result: Analysis;
  if (file) {
    result = await verifyFileClaim(validateFile(file), weights, opts);
  } else if (isUrlInput(clean)) {
    result = await verifyUrlClaim(clean, weights, opts);
  } else {
    result = await verifyText(clean, weights, opts);
  }
  return { ...result, category };
}
