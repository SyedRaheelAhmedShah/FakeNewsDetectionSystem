import React from 'react';
import { Lock, Mail, User } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import PasswordStrength from '../../components/form/PasswordStrength';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import { appConfig } from '../../config/app';
import { useForm } from '../../hooks/useForm';
import { ROUTES } from '../../navigation/routes';
import type { RootScreenProps } from '../../navigation/types';
import { saveSession } from '../../services/sessionStorage';
import { loadHistory } from '../../services/localPersistence';
import { useAppDispatch } from '../../store/hooks';
import { loginSuccess } from '../../store/slices/authSlice';
import { signup } from '../../services/authService';
import { getHttpStatus } from '../../utils/errors';
import { signupSchema } from '../../validation/auth';

const INITIAL = { name: '', email: '', password: '', confirm: '' };
const HTTP_CONFLICT = 409;

export default function SignupScreen({ navigation }: RootScreenProps<'Signup'>) {
  const dispatch = useAppDispatch();
  const form = useForm({
    initialValues: INITIAL,
    schema: signupSchema,
    fallbackError: 'Signup failed.',
    onSubmit: async ({ name, email, password }, { setFieldError }) => {
      let user;
      try {
        // Real server signup: account created + tokens stored in keychain.
        // There is no OTP step — the backend has no OTP.
        user = await signup(name.trim(), email.trim(), password);
      } catch (error) {
        if (getHttpStatus(error) === HTTP_CONFLICT) {
          setFieldError('email', 'An account with this email already exists. Sign in instead.');
          return;
        }
        throw error;
      }
      await loadHistory(user.email);
      await saveSession(user);
      dispatch(loginSuccess(user));
      // Signup can also be opened on top of the Guest app.
      navigation.reset({ index: 0, routes: [{ name: ROUTES.App }] });
    },
  });

  return (
    <AuthLayout title="Create your account">
      <FormField label="Full name" kind="name" icon={User} placeholder="Alex Rivera" maxLength={appConfig.limits.nameMax} {...form.bind('name')} />
      <FormField label="Email" kind="username" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
      <FormField
        label="Password"
        kind="newPassword"
        icon={Lock}
        placeholder={`At least ${appConfig.limits.passwordMin} characters`}
        maxLength={appConfig.limits.passwordMax}
        footer={<PasswordStrength password={form.values.password} />}
        {...form.bind('password')}
      />
      <FormField label="Confirm password" kind="newPassword" icon={Lock} placeholder="Repeat password" maxLength={appConfig.limits.passwordMax} {...form.bind('confirm')} />
      {form.submitError ? <Notice tone="error" message={form.submitError} /> : null}
      <Btn title="Create account" loading={form.isSubmitting} onPress={form.submit} />
      <Btn title="Already have an account? Login" variant="ghost" disabled={form.isSubmitting} onPress={() => navigation.navigate(ROUTES.Login)} />
    </AuthLayout>
  );
}
