import { configureStore } from '@reduxjs/toolkit';
import { baseApi } from './api/baseApi';
import auth from './slices/authSlice';
import settings from './slices/settingsSlice';
import chat from './slices/chatSlice';
import history from './slices/historySlice';

export const store = configureStore({ reducer: { auth, settings, history, chat, [baseApi.reducerPath]: baseApi.reducer }, middleware: getDefaultMiddleware => getDefaultMiddleware().concat(baseApi.middleware) });
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
