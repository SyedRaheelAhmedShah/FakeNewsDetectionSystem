import * as yup from 'yup';
import { appConfig } from '../config/app';

export { validateFields } from './validate';

const { limits } = appConfig;

// `required` comes first so an empty field reports "required" rather than a length/format error.
const email = yup
  .string()
  .trim()
  .required('Email is required.')
  .max(limits.emailMax, 'Email is too long.')
  .email('Enter a valid email.');

const name = yup
  .string()
  .trim()
  .required('Name is required.')
  .min(limits.nameMin, `Use at least ${limits.nameMin} characters.`)
  .max(limits.nameMax, `Use at most ${limits.nameMax} characters.`);

const newPassword = yup
  .string()
  .required('Password is required.')
  .min(limits.passwordMin, `Use at least ${limits.passwordMin} characters.`)
  .max(limits.passwordMax, `Use at most ${limits.passwordMax} characters.`);

const confirm = yup
  .string()
  .required('Confirm your password.')
  .oneOf([yup.ref('password')], 'Passwords do not match.');

export const loginSchema = yup.object({ email, password: yup.string().required('Password is required.') });
export const signupSchema = yup.object({ name, email, password: newPassword, confirm });
export const forgotSchema = yup.object({ email });
export const resetSchema = yup.object({ password: newPassword, confirm });
export const otpSchema = yup.object({
  code: yup
    .string()
    .required('Code is required.')
    .matches(new RegExp(`^\\d{${limits.otpDigits}}$`), `Enter ${limits.otpDigits} digits.`),
});
