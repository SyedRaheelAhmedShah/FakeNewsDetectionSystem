import React, { useCallback, useRef, useState } from 'react';
import AuthLayout from '../../components/common/AuthLayout';
import OtpInput from '../../components/form/OtpInput';
import { Body, Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import { USE_MOCK } from '../../config/index';
import { appConfig } from '../../config/app';
import { useCountdown } from '../../hooks/useCountdown';
import { useForm } from '../../hooks/useForm';
import { ROUTES } from '../../navigation/routes';
import type { AuthScreenProps } from '../../navigation/types';
import { resendOtp, verifyOtp } from '../../services/authService';
import { loadHistory } from '../../services/localPersistence';
import { saveSession } from '../../services/sessionStorage';
import { useAppDispatch } from '../../store/hooks';
import { loginSuccess } from '../../store/slices/authSlice';
import { otpSchema } from '../../validation/auth';

const INITIAL = { code: '' };
const { otpDigits } = appConfig.limits;

export default function OTPScreen({ navigation, route }: AuthScreenProps<'OTP'>) {
  const { email, purpose, name } = route.params;
  const dispatch = useAppDispatch();
  const { remaining, restart } = useCountdown(appConfig.timing.otpCooldown);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<{ tone: 'info' | 'error'; message: string }>();
  const resendLock = useRef(false);

  const form = useForm({
    initialValues: INITIAL,
    schema: otpSchema,
    fallbackError: 'Verification or session storage failed. Please retry.',
    trustErrorMessages: false,
    onSubmit: async ({ code }) => {
      const user = await verifyOtp(email, code, name);
      if (purpose === 'signup') {
        await loadHistory(user.email);
        await saveSession(user);
        dispatch(loginSuccess(user));
      } else {
        navigation.replace(ROUTES.ResetPassword, { email });
      }
    },
  });

  const resend = useCallback(async () => {
    if (resendLock.current || remaining > 0) return;
    resendLock.current = true;
    setResending(true);
    setResendNotice(undefined);
    try {
      await resendOtp(email);
      restart();
      form.setValue('code', '');
      setResendNotice({ tone: 'info', message: 'Preview code available; no email sent.' });
    } catch {
      setResendNotice({ tone: 'error', message: 'Could not resend. Try again.' });
    } finally {
      resendLock.current = false;
      setResending(false);
    }
  }, [email, form, remaining, restart]);

  const { ref, value, error, onBlur } = form.bind('code');

  return (
    <AuthLayout
      title="Verify your email"
      subtitle={USE_MOCK ? `Preview verification for ${email} (no email sent)` : `Enter the ${otpDigits}-digit code sent to ${email}`}
    >
      {USE_MOCK ? <Body muted>Preview only: any {otpDigits} digits work.</Body> : null}
      <OtpInput
        ref={ref}
        label="Code"
        length={otpDigits}
        value={value}
        error={error}
        autoFocus
        disabled={form.isSubmitting}
        onBlur={onBlur}
        onChange={text => form.setValue('code', text)}
        onComplete={() => void form.submit()}
      />
      {form.submitError ? <Notice tone="error" message={form.submitError} /> : null}
      {resendNotice ? <Notice tone={resendNotice.tone} message={resendNotice.message} /> : null}
      <Btn title="Verify" loading={form.isSubmitting} disabled={value.length !== otpDigits} onPress={form.submit} />
      <Btn
        title={remaining > 0 ? `Resend in ${remaining}s` : 'Resend code'}
        variant="ghost"
        loading={resending}
        disabled={remaining > 0 || form.isSubmitting}
        onPress={resend}
      />
    </AuthLayout>
  );
}
