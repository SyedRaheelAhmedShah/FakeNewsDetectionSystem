import React, { useCallback, useRef, useState } from 'react';
import AuthLayout from '../../components/common/AuthLayout';
import OtpInput from '../../components/form/OtpInput';
import { Body, Btn } from '../../components/common/ui';
import { Notice } from '../../components/common/sections';
import LocalProfileNotice from './LocalProfileNotice';
import { appConfig } from '../../config/app';
import { useCountdown } from '../../hooks/useCountdown';
import { useForm } from '../../hooks/useForm';
import { ROUTES } from '../../navigation/routes';
import type { AuthScreenProps } from '../../navigation/types';
import { resendOtp, verifyOtp } from '../../services/authService';
import { rememberLoginEmail } from '../../services/sessionStorage';
import { useAppDispatch } from '../../store/hooks';
import { setRememberedEmail } from '../../store/slices/authSlice';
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
        await rememberLoginEmail(user.email);
        dispatch(setRememberedEmail(user.email));
        navigation.replace(ROUTES.Login);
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
      setResendNotice({ tone: 'info', message: 'No email sent. Enter any digits to continue locally.' });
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
      subtitle={`Local confirmation for ${email} — no email was sent.`}
    >
      <LocalProfileNotice />
      <Body muted>
        Because the backend has no auth yet, this step only confirms the profile on this
        device: enter any {otpDigits} digits to continue. It does not verify ownership of
        the email address.
      </Body>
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
        title={remaining > 0 ? `Wait ${remaining}s` : 'Restart timer'}
        variant="ghost"
        loading={resending}
        disabled={remaining > 0 || form.isSubmitting}
        onPress={resend}
      />
    </AuthLayout>
  );
}
