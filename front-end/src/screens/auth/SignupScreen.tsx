import React from 'react';
import { Lock, Mail, User } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import PasswordStrength from '../../components/form/PasswordStrength';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import { USE_MOCK } from '../../config';
import { appConfig } from '../../config/app';
import { useForm } from '../../hooks/useForm';
import { ROUTES } from '../../navigation/routes';
import type { AuthScreenProps } from '../../navigation/types';
import { rememberLoginEmail } from '../../services/sessionStorage';
import { useAppDispatch } from '../../store/hooks';
import { setRememberedEmail } from '../../store/slices/authSlice';
import { signup } from '../../services/authService';
import { getHttpStatus } from '../../utils/errors';
import { signupSchema } from '../../validation/auth';

const INITIAL = { name: '', email: '', password: '', confirm: '' };
const HTTP_CONFLICT = 409;

export default function SignupScreen({ navigation }: AuthScreenProps<'Signup'>) {
  const dispatch = useAppDispatch();
  const form = useForm({
    initialValues: INITIAL,
    schema: signupSchema,
    fallbackError: 'Signup failed.',
    onSubmit: async ({ name, email, password }, { setFieldError }) => {
      try {
        await signup(name.trim(), email.trim(), password);
      } catch (error) {
        if (getHttpStatus(error) === HTTP_CONFLICT) {
          setFieldError('email', 'An account with this email already exists.');
          return;
        }
        throw error;
      }
      await rememberLoginEmail(email.trim());
      dispatch(setRememberedEmail(email.trim()));
      if (!USE_MOCK) {
        navigation.navigate(ROUTES.Login);
        return;
      }
      navigation.navigate(ROUTES.OTP, { email: email.trim(), purpose: 'signup', name: name.trim() });
    },
  });

  return (
    <AuthLayout title="Create your account" subtitle="Join VeriCheck and start fact-checking.">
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
      <Btn title="Sign up" loading={form.isSubmitting} onPress={form.submit} />
    </AuthLayout>
  );
}
