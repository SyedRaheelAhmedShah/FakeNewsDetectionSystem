import React, { useState } from 'react';
import { Lock } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import PasswordStrength from '../../components/form/PasswordStrength';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import LocalProfileNotice from './LocalProfileNotice';
import { appConfig } from '../../config/app';
import { useForm } from '../../hooks/useForm';
import type { AuthScreenProps } from '../../navigation/types';
import { resetSchema } from '../../validation/auth';

const INITIAL = { password: '', confirm: '' };

export default function ResetPasswordScreen({ navigation }: AuthScreenProps<'ResetPassword'>) {
  const [done, setDone] = useState(false);

  // Local profile only: there is no server password to change, so completing
  // the form honestly reports that nothing was changed remotely.
  const form = useForm({
    initialValues: INITIAL,
    schema: resetSchema,
    onSubmit: (_values, { reset }) => {
      reset();
      setDone(true);
    },
  });

  return (
    <AuthLayout title="Reset password" subtitle="Local profile only — no server password exists to change.">
      <LocalProfileNotice />
      {done ? (
        <>
          <Notice tone="info" message="No server password was changed, because the backend has no auth yet. Sign in with your local profile, or create a new local profile if you cannot access it." />
          <Btn title="Return to login" onPress={() => navigation.popToTop()} />
        </>
      ) : (
        <>
          <FormField
            label="New password"
            kind="newPassword"
            icon={Lock}
            maxLength={appConfig.limits.passwordMax}
            footer={<PasswordStrength password={form.values.password} />}
            {...form.bind('password')}
          />
          <FormField label="Confirm password" kind="newPassword" icon={Lock} maxLength={appConfig.limits.passwordMax} {...form.bind('confirm')} />
          <Btn title="Finish" loading={form.isSubmitting} onPress={form.submit} />
        </>
      )}
    </AuthLayout>
  );
}
