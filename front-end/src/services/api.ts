import { appConfig } from '../config/app';
import axios from 'axios';
import { API_BASE_URL } from '../config/index';

const allowed = (url: string) => /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(url) || (__DEV__ && /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/i.test(url));
export function requireApi() {
  if (!allowed(API_BASE_URL)) throw new Error('Invalid backend address. Configure an HTTPS origin or a local debug HTTP origin.');
}
export const api = axios.create({ baseURL: API_BASE_URL, timeout: appConfig.timing.apiTimeout });
let authToken: string | undefined;
export const getAuthToken = () => authToken;
export const setAuthToken = (token?: string) => {
  authToken = token;
  if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete api.defaults.headers.common.Authorization;
};
api.interceptors.request.use(config => {
  requireApi();
  // Only fixed, relative API routes; no React Native URL polyfill required.
  if (config.baseURL !== API_BASE_URL || !/^\/(?!\/)[a-zA-Z0-9_/%.-]+$/.test(config.url ?? '') || /[\\]/.test(config.url ?? '')) {
    throw new Error('Invalid API endpoint or external origin rejected.');
  }
  return config;
});
api.interceptors.response.use(response => response, error => {
  if (!axios.isAxiosError(error)) return Promise.reject(error);
  if (error.response) {
    const detail = error.response.data?.detail;
    return Promise.reject(Object.assign(new Error(`Backend HTTP ${error.response.status}${typeof detail === 'string' ? ': ' + detail : '.'}`), { status: error.response.status }));
  }
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return Promise.reject(new Error(`Backend request timed out at ${API_BASE_URL}. Check FastAPI logs and test with free search disabled.`));
  return Promise.reject(new Error(`Cannot reach ${API_BASE_URL}. Check emulator connectivity, FastAPI and debug HTTP permission. (${error.code ?? error.message})`));
});
