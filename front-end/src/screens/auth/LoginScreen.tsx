import React, { useEffect, useMemo } from 'react';
import { Alert } from 'react-native';
import { Lock, Mail } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import { useForm } from '../../hooks/useForm';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { login } from '../../services/authService';
import { loadHistory } from '../../services/localPersistence';
import { saveSession, forgetLoginEmail } from '../../services/sessionStorage';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { loginSuccess, setRememberedEmail } from '../../store/slices/authSlice';
import { loginErrorMessage } from '../../utils/errors';
import { loginSchema } from '../../validation/auth';

export default function LoginScreen({ navigation }: RootScreenProps<'Login'>) {
  const dispatch = useAppDispatch();
  const rememberedEmail = useAppSelector(s => s.auth.rememberedEmail);
  const initialValues = useMemo(() => ({ email: rememberedEmail, password: '' }), [rememberedEmail]);

  const form = useForm({
    initialValues,
    schema: loginSchema,
    fallbackError: 'Login failed. Please try again.',
    onSubmit: async ({ email, password }, { setSubmitError }) => {
      let user;
      try {
        user = await login(email.trim(), password);
      } catch (error) {
        // Always show a simple reason. Never fail silently.
        setSubmitError(loginErrorMessage(error));
        return;
      }
      await loadHistory(user.email);
      await saveSession(user);
      dispatch(loginSuccess(user));
      // Login was opened on top of the Guest app, so changing state alone
      // does not move the screen. Reset navigation to the main app.
      navigation.reset({ index: 0, routes: [{ name: ROUTES.App }] });
    },
  });

  const { setValue } = form;
  useEffect(() => { setValue('email', rememberedEmail); }, [rememberedEmail, setValue]);

  return (
    <AuthLayout brand title="Welcome back">
      <FormField label="Email" kind="username" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
      <FormField label="Password" kind="password" icon={Lock} placeholder="••••••••" {...form.bind('password')} />
      {rememberedEmail ? <Btn title="Forget saved email" variant="ghost" disabled={form.isSubmitting} onPress={async () => {
        try { await forgetLoginEmail(); dispatch(setRememberedEmail('')); }
        catch { Alert.alert('Could not forget email', 'Please try again.'); }
      }} /> : null}
      {form.submitError ? <Notice tone="error" message={form.submitError} /> : null}
      <Btn title="Login" loading={form.isSubmitting} disabled={form.isSubmitting} onPress={form.submit} />
      <Btn title="Forgot password?" variant="ghost" disabled={form.isSubmitting} onPress={() => navigation.navigate(ROUTES.ForgotPassword)} />
      <Btn title="Create account" variant="secondary" disabled={form.isSubmitting} onPress={() => navigation.navigate(ROUTES.Signup)} />
    </AuthLayout>
  );
}
