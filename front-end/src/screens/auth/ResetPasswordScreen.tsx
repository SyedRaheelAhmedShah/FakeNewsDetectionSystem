import React, { useState } from 'react';
import { Lock } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import PasswordStrength from '../../components/form/PasswordStrength';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import { USE_MOCK } from '../../config';
import { appConfig } from '../../config/app';
import { useForm } from '../../hooks/useForm';
import type { AuthScreenProps } from '../../navigation/types';
import { resetSchema } from '../../validation/auth';

const INITIAL = { password: '', confirm: '' };

export default function ResetPasswordScreen({ navigation }: AuthScreenProps<'ResetPassword'>) {
  const [done, setDone] = useState(false);

  // Preview only: no backend call exists yet, so completing the form just shows the demo result.
  const form = useForm({
    initialValues: INITIAL,
    schema: resetSchema,
    onSubmit: (_values, { reset }) => {
      reset();
      setDone(true);
    },
  });

  return (
    <AuthLayout title="Reset password" subtitle="Preview only — no real password is changed.">
      {done ? (
        <>
          <Notice tone="info" message="Demo flow completed. No account password was changed." />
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
          <Btn title="Complete preview" disabled={!USE_MOCK} onPress={form.submit} />
        </>
      )}
    </AuthLayout>
  );
}
