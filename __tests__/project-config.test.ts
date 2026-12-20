/**
 * Smoke tests for project completeness: app registration name, backend URL
 * validation rules used by Settings, and honest local-profile labelling.
 */
import appJson from '../app.json';
import { validateApiBaseUrl } from '../front-end/src/config';
import { LOCAL_PROFILE_MESSAGE } from '../front-end/src/screens/auth/LocalProfileNotice';

describe('app.json', () => {
  it('registers the native component name index.js expects', () => {
    expect(appJson.name).toBe('FakeNewsDetection');
    expect(appJson.displayName).toBe('VeriCheck');
  });
});

describe('validateApiBaseUrl', () => {
  it('accepts emulator, simulator, LAN and HTTPS origins in dev', () => {
    expect(validateApiBaseUrl('http://10.0.2.2:8000', { isDev: true })).toEqual({
      ok: true,
      url: 'http://10.0.2.2:8000',
    });
    expect(validateApiBaseUrl('http://localhost:8000/', { isDev: true }).ok).toBe(true);
    expect(validateApiBaseUrl('http://192.168.1.10:8000', { isDev: true }).ok).toBe(true);
    expect(validateApiBaseUrl('https://api.example.com', { isDev: false }).ok).toBe(true);
  });

  it('rejects public HTTP, paths and credentials', () => {
    expect(validateApiBaseUrl('http://example.com:8000', { isDev: true }).ok).toBe(false);
    expect(validateApiBaseUrl('http://10.0.2.2:8000/health', { isDev: true }).ok).toBe(false);
    expect(validateApiBaseUrl('https://user:pass@example.com', { isDev: true }).ok).toBe(false);
    expect(validateApiBaseUrl('http://10.0.2.2:8000', { isDev: false }).ok).toBe(false);
  });
});

describe('local profile labelling', () => {
  it('states the account is on-device only and backend has no auth', () => {
    expect(LOCAL_PROFILE_MESSAGE).toContain('stored on this device only');
    expect(LOCAL_PROFILE_MESSAGE).toContain('backend has no auth yet');
  });
});
