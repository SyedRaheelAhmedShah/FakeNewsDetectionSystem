/**
 * Backend-URL validation + FastAPI error parsing tests. Pure logic only;
 * no network, no React Native modules (AsyncStorage is lazy-required).
 */
import { validateApiBaseUrl } from '../../config';
import { ApiError, isApiError, parseFastApiDetail } from '../api';

describe('validateApiBaseUrl', () => {
  it('allows HTTPS anywhere and normalizes trailing slash / case', () => {
    expect(validateApiBaseUrl('https://Example.COM:8443/', { isDev: false }))
      .toEqual({ ok: true, url: 'https://example.com:8443' });
    expect(validateApiBaseUrl('https://192.168.1.20:8000', { isDev: false }).ok).toBe(true);
  });

  it('allows dev HTTP only for loopback / emulator / private LAN', () => {
    for (const url of [
      'http://10.0.2.2:8000', 'http://localhost:8000', 'http://127.0.0.1:8000',
      'http://192.168.1.20:8000', 'http://10.1.2.3:8000',
      'http://172.16.0.5:8000', 'http://172.31.255.1:8000',
    ]) {
      expect(validateApiBaseUrl(url, { isDev: true }).ok).toBe(true);
    }
    for (const url of [
      'http://8.8.8.8:8000', 'http://172.32.0.1:8000', 'http://example.com',
      'http://192.169.1.1:8000',
    ]) {
      expect(validateApiBaseUrl(url, { isDev: true }).ok).toBe(false);
    }
  });

  it('rejects all HTTP in release builds', () => {
    expect(validateApiBaseUrl('http://10.0.2.2:8000', { isDev: false }).ok).toBe(false);
    expect(validateApiBaseUrl('http://192.168.1.20:8000', { isDev: false }).ok).toBe(false);
  });

  it('rejects paths, credentials, bad ports and junk', () => {
    for (const url of [
      '', '   ', 'not a url', 'ftp://example.com',
      'https://example.com/api', 'https://user:pass@example.com',
      'https://example.com?x=1', 'https://example.com:99999',
      'https://example.com:abc', 'https://999.1.1.1',
    ]) {
      expect(validateApiBaseUrl(url, { isDev: true }).ok).toBe(false);
    }
  });
});

describe('parseFastApiDetail', () => {
  it('reads a string detail', () => {
    expect(parseFastApiDetail({ detail: 'Report not found.' })).toBe('Report not found.');
  });

  it('flattens a FastAPI 422 detail array with field names', () => {
    expect(parseFastApiDetail({
      detail: [
        { loc: ['body', 'text'], msg: 'Field required', type: 'missing' },
        { loc: ['body', 'max_queries'], msg: 'Input should be less than or equal to 20', type: 'less_than_equal' },
      ],
    })).toBe('text: Field required; max_queries: Input should be less than or equal to 20');
  });

  it('returns undefined for unusable bodies', () => {
    expect(parseFastApiDetail(null)).toBeUndefined();
    expect(parseFastApiDetail({})).toBeUndefined();
    expect(parseFastApiDetail({ detail: [] })).toBeUndefined();
  });
});

describe('ApiError', () => {
  it('carries kind/status and is recognised by isApiError', () => {
    const error = new ApiError('rate_limited', 'slow down', { status: 429, retryAfterSeconds: 60 });
    expect(error).toBeInstanceOf(Error);
    expect(error.kind).toBe('rate_limited');
    expect(error.status).toBe(429);
    expect(error.retryAfterSeconds).toBe(60);
    expect(isApiError(error)).toBe(true);
    expect(isApiError(new Error('x'))).toBe(false);
  });
});
