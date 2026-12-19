import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE_URL } from '../../config';
import { appConfig } from '../../config/app';
import { getAuthToken, requireApi } from '../../services/api';

const request = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  timeout: appConfig.timing.apiTimeout,
  prepareHeaders: headers => {
    const token = getAuthToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return headers;
  },
});

export const baseApi = createApi({
  reducerPath: 'serverApi',
  baseQuery: async (args, api, extraOptions) => {
    try {
      requireApi();
      return await request(args, api, extraOptions);
    } catch {
      return { error: { status: 'CUSTOM_ERROR' as const, error: 'API configuration is unavailable.' } };
    }
  },
  endpoints: () => ({}),
});
