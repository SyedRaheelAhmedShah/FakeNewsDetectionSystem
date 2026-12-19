import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE_URL } from '../../config';
export const baseApi = createApi({ reducerPath: 'serverApi', baseQuery: fetchBaseQuery({ baseUrl: API_BASE_URL }), endpoints: () => ({}) });
