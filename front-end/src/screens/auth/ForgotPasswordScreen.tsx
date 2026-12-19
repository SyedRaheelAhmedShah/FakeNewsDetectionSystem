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
    fallbackError: 'Could not send the code.',
    trustErrorMessages: false,
    onSubmit: async ({ email }) => {
      await requestPasswordReset(email.trim());
      navigation.navigate(ROUTES.OTP, { email: email.trim(), purpose: 'forgot' });
    },
  });

  return (
    <AuthLayout title="Forgot password?" subtitle="Development preview: no email will be sent.">
      <FormField label="Email" kind="email" icon={Mail} placeholder="you@example.com" {...form.bind('email')} />
      {form.submitError ? <Notice tone="error" message={form.submitError} /> : null}
      <Btn title="Send code" loading={form.isSubmitting} onPress={form.submit} />
    </AuthLayout>
  );
}
