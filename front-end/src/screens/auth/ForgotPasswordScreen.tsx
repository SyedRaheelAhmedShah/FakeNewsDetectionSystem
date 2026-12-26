import React from 'react';
import { Mail } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import { useForm } from '../../hooks/useForm';
import { ROUTES } from '../../navigation/routes';
import type { AuthScreenProps } from '../../navigation/types';
import { requestPasswordReset } from '../../services/authService';
import { forgotSchema } from '../../validation/auth';

const INITIAL = { email: '' };

export default function ForgotPasswordScreen({ navigation }: AuthScreenProps<'ForgotPassword'>) {
  const form = useForm({
    initialValues: INITIAL,
    schema: forgotSchema,
    fallbackError: 'Could not request a password reset.',
    onSubmit: async ({ email }) => {
      // Real backend call. Response is generic (no account enumeration).
      // The 6-digit code is emailed only when backend SMTP is configured;
      // in explicit local-dev mode the backend returns dev_reset_code and
      // we pass it in memory to the reset screen (never stored/logged).
      const result = await requestPasswordReset(email.trim());
      navigation.navigate(ROUTES.ResetPassword, {
        email: email.trim(),
        devResetCode: result.devResetCode,
      });
    },
  });

  return (
    <AuthLayout
      title="Forgot password?"
    >
      <FormField label="Email" kind="email" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
      {form.submitError ? <Notice tone="error" message={form.submitError} /> : null}
      <Btn title="Send reset code" loading={form.isSubmitting} onPress={form.submit} />
      <Btn
        title="I already have a reset code"
        variant="ghost"
        disabled={form.isSubmitting}
        onPress={() => navigation.navigate(ROUTES.ResetPassword, {})}
      />
    </AuthLayout>
  );
}
