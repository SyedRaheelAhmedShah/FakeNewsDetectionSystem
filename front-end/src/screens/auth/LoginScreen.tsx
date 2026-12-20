import React, { useEffect, useMemo } from 'react';
import { Alert } from 'react-native';
import { Lock, Mail } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import LocalProfileNotice from './LocalProfileNotice';
import { useForm } from '../../hooks/useForm';
import { ROUTES } from '../../navigation/routes';
import type { AuthScreenProps } from '../../navigation/types';
import { login } from '../../services/authService';
import { loadHistory } from '../../services/localPersistence';
import { saveSession, forgetLoginEmail } from '../../services/sessionStorage';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { loginSuccess, setRememberedEmail } from '../../store/slices/authSlice';
import { loginSchema } from '../../validation/auth';



export default function LoginScreen({ navigation }: AuthScreenProps<'Login'>) {
  const dispatch = useAppDispatch();
  const rememberedEmail = useAppSelector(s => s.auth.rememberedEmail);
  const initialValues = useMemo(() => ({ email: rememberedEmail, password: '' }), [rememberedEmail]);

  const form = useForm({
    initialValues,
    schema: loginSchema,
    fallbackError: 'Login failed.',
    onSubmit: async ({ email, password }) => {
      const user = await login(email.trim(), password);
      await loadHistory(user.email);
      const saved = await saveSession(user);
      if (!saved) Alert.alert('Session is temporary', 'Secure device storage is unavailable. You will need to sign in after restarting.');
      dispatch(loginSuccess(user));
    },
  });

  const { setValue } = form;
  useEffect(() => { setValue('email', rememberedEmail); }, [rememberedEmail, setValue]);

  return (
    <AuthLayout brand title="Welcome back" subtitle="Sign in to your local profile to verify news with VeriCheck.">
      <LocalProfileNotice />
      <FormField label="Email" kind="username" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
      <FormField label="Password" kind="password" icon={Lock} placeholder="••••••••" {...form.bind('password')} />
      {rememberedEmail ? <Btn title="Forget saved email" variant="ghost" disabled={form.isSubmitting} onPress={async () => {
        try { await forgetLoginEmail(); dispatch(setRememberedEmail('')); }
        catch { Alert.alert('Could not forget email', 'Please try again.'); }
      }} /> : null}
      {form.submitError ? <Notice tone="error" message={form.submitError} /> : null}
      <Btn title="Login" loading={form.isSubmitting} onPress={form.submit} />
      <Btn title="Forgot password?" variant="ghost" disabled={form.isSubmitting} onPress={() => navigation.navigate(ROUTES.ForgotPassword)} />
      <Btn title="Create account" variant="secondary" disabled={form.isSubmitting} onPress={() => navigation.navigate(ROUTES.Signup)} />
    </AuthLayout>
  );
}
