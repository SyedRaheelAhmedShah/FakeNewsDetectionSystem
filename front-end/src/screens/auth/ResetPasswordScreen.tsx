import React, { useState } from 'react';
import { KeyRound, Lock, Mail } from 'lucide-react-native';
import AuthLayout from '../../components/common/AuthLayout';
import FormField from '../../components/form/FormField';
import PasswordStrength from '../../components/form/PasswordStrength';
import { Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import { appConfig } from '../../config/app';
import type { AuthScreenProps } from '../../navigation/types';
import { resetPassword } from '../../services/authService';
import { getErrorMessage } from '../../utils/errors';

/**
 * Forgot password, step 2 and 3 (User and Admin):
 * first enter the 6-digit code sent to the email, then the next
 * screen asks for the new password and confirm new password.
 * The backend checks the code when the new password is submitted;
 * wrong or expired code = no change.
 */
export default function ResetPasswordScreen({ navigation, route }: AuthScreenProps<'ResetPassword'>) {
  const { email: routeEmail, devResetCode } = route.params ?? {};
  const [step, setStep] = useState<'code' | 'password' | 'done'>('code');
  const [email, setEmail] = useState(routeEmail ?? '');
  const [code, setCode] = useState(devResetCode ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const goToPasswordStep = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setError(null);
    setStep('password');
  };

  const submit = async () => {
    if (busy) return;
    if (password.length < appConfig.limits.passwordMin) {
      setError(`New password must be at least ${appConfig.limits.passwordMin} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email.trim(), code.trim(), password);
      setStep('done');
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid or expired code. Request a new code.'));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done') {
    return (
      <AuthLayout title="Reset password">
        <Notice tone="info" message="Password changed." />
        <Btn title="Return to login" onPress={() => navigation.popToTop()} />
      </AuthLayout>
    );
  }

  if (step === 'code') {
    return (
      <AuthLayout title="Enter code">
        {devResetCode ? (
          <Notice
            tone="warning"
            message="Dev mode: code pre-filled (SMTP not configured)."
          />
        ) : (
          <Notice
            tone="info"
            message="Code expires in 15 minutes."
          />
        )}
        <FormField
          label="Email"
          kind="email"
          icon={Mail}
          placeholder="you@example.com"
          value={email}
          onChangeText={setEmail}
        />
        <FormField
          label="6-digit code"
          kind="text"
          icon={KeyRound}
          placeholder="123456"
          keyboardType="number-pad"
          maxLength={6}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          value={code}
          onChangeText={setCode}
        />
        {error ? <Notice tone="error" message={error} /> : null}
        <Btn title="Continue" onPress={goToPasswordStep} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="New password">
      <FormField
        label="New password"
        kind="newPassword"
        icon={Lock}
        maxLength={appConfig.limits.passwordMax}
        footer={<PasswordStrength password={password} />}
        value={password}
        onChangeText={setPassword}
      />
      <FormField
        label="Confirm new password"
        kind="newPassword"
        icon={Lock}
        maxLength={appConfig.limits.passwordMax}
        value={confirm}
        onChangeText={setConfirm}
      />
      {error ? <Notice tone="error" message={error} /> : null}
      <Btn title="Reset password" loading={busy} onPress={() => void submit()} />
      <Btn
        title="Back to code"
        variant="ghost"
        disabled={busy}
        onPress={() => { setError(null); setStep('code'); }}
      />
    </AuthLayout>
  );
}
