import { runtimeConfig } from './runtime';
export const API_BASE_URL = runtimeConfig.apiBaseUrl;
export const USE_MOCK = __DEV__ && runtimeConfig.developmentPreview;
