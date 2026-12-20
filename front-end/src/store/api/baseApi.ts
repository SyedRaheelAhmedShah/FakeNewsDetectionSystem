import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { getApiBaseUrl } from '../../config';
import { appConfig } from '../../config/app';
import { requireApi } from '../../services/api';

/**
 * RTK Query base API. The base URL is resolved per request from
 * config.getApiBaseUrl() so a Settings backend-URL change applies without
 * restarting. No Authorization header: the backend has no auth endpoints and
 * no API key may be sent from the app. Prefer services/backend.ts for the
 * typed verification endpoints; this exists for legacy injected endpoints.
 */
export const baseApi = createApi({
  reducerPath: 'serverApi',
  baseQuery: async (args, api, extraOptions) => {
    try {
      requireApi();
    } catch (e) {
      return {
        error: {
          status: 'CUSTOM_ERROR' as const,
          error: e instanceof Error ? e.message : 'API configuration is unavailable.',
        },
      };
    }
    const request = fetchBaseQuery({
      baseUrl: getApiBaseUrl(),
      timeout: appConfig.timing.apiTimeout,
      prepareHeaders: headers => {
        headers.set('Accept', 'application/json');
        return headers;
      },
    });
    return request(args, api, extraOptions);
  },
  endpoints: () => ({}),
});
