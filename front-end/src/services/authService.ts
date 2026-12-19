import {api,setAuthToken} from './api';
import { appConfig } from '../config/app';
import { USE_MOCK } from '../config/index';
import { User } from '../types/index';
import { sleep } from '../utils/helpers';

export const login = async (email: string, password: string): Promise<User> => {
  if (USE_MOCK) {
    await sleep(0);
    return { role: 'user', name: email.split('@')[0], email };
  }
  const {data}=await api.post<{token:string;user:User}>('/api/v1/auth/login',{email,password});
  if (!data || typeof data.token !== 'string' || !data.token.trim() || !data.user || typeof data.user.email !== 'string' || typeof data.user.name !== 'string') throw new Error('Invalid login response.');
  setAuthToken(data.token); return data.user;
};

export const signup = async (name: string, email: string, password: string): Promise<void> => {
  if (USE_MOCK) { await sleep(0); return; }
  await api.post('/api/v1/auth/register',{name,email,password});
};

export const requestPasswordReset = async (_email: string): Promise<void> => {
  if (USE_MOCK) { await sleep(0); return; }
  throw new Error('Real authentication is not connected in this phase.');
};

// Mock mode accepts any 6-digit code.
export const verifyOtp = async (email: string, code: string, name?: string): Promise<User> => {
  if (USE_MOCK) {
    await sleep(0);
    if (!new RegExp(`^\\d{${appConfig.limits.otpDigits}}$`).test(code)) { throw new Error('Invalid code'); }
    return { role: 'user', name: name || email.split('@')[0], email };
  }
  throw new Error('Real authentication is not connected in this phase.');
};

export const resendOtp = async (_email: string): Promise<void> => {
  if (USE_MOCK) { await sleep(300); return; }
  throw new Error('Real authentication is not connected in this phase.');
};
