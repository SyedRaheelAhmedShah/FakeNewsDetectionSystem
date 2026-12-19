import React from 'react';
import { Lock, Mail } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import { USE_MOCK } from '../../config';
import { useForm } from '../../hooks/useForm';
import { ROUTES } from '../../navigation/routes';
import type { AuthScreenProps } from '../../navigation/types';
import { login } from '../../services/authService';
import { loadHistory } from '../../services/localPersistence';
import { saveSession } from '../../services/sessionStorage';
import { useAppDispatch } from '../../store/hooks';
import { loginSuccess } from '../../store/slices/authSlice';
import { loginSchema } from '../../validation/auth';

const INITIAL = { email: '', password: '' };

export default function LoginScreen({ navigation }: AuthScreenProps<'Login'>) {
  const dispatch = useAppDispatch();

  const form = useForm({
    initialValues: INITIAL,
    schema: loginSchema,
    fallbackError: 'Login failed.',
    onSubmit: async ({ email, password }) => {
      const user = await login(email.trim(), password);
      await loadHistory(user.email);
      await saveSession(user);
      dispatch(loginSuccess(user));
    },
  });

  return (
    <AuthLayout brand title="Welcome back" subtitle="Log in to verify news with VeriCheck.">
      <FormField label="Email" kind="email" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
      <FormField label="Password" kind="password" icon={Lock} placeholder="••••••••" {...form.bind('password')} />
      {form.submitError ? <Notice tone="error" message={form.submitError} /> : null}
      <Btn title="Login" loading={form.isSubmitting} onPress={form.submit} />
      {USE_MOCK ? <Btn title="Forgot password?" variant="ghost" onPress={() => navigation.navigate(ROUTES.ForgotPassword)} /> : null}
      <Btn title="Create account" variant="secondary" disabled={form.isSubmitting} onPress={() => navigation.navigate(ROUTES.Signup)} />
    </AuthLayout>
  );
}
