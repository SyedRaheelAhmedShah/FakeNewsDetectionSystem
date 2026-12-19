import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TextInput } from 'react-native';
import type { ElementRef } from 'react';
type TextInputInstance = ElementRef<typeof TextInput>;
import type { AnyObjectSchema } from 'yup';
import { validateFields, type FieldErrors } from '../validation/validate';
import { getErrorMessage } from '../utils/errors';

type Values = Record<string, string>;

export interface FormHelpers<V extends Values> {
  setFieldError: (name: keyof V & string, message: string) => void;
  setSubmitError: (message?: string) => void;
  reset: () => void;
}

export interface UseFormOptions<V extends Values> {
  initialValues: V;
  schema: AnyObjectSchema;
  onSubmit: (values: V, helpers: FormHelpers<V>) => Promise<void> | void;
  /** Shown when onSubmit throws something without a usable message. */
  fallbackError?: string;
  /** Show raw `Error.message` text from thrown errors (default true). */
  trustErrorMessages?: boolean;
}

/**
 * Small, dependency-free form engine on top of yup.
 *
 * - Validation is *derived* from the current values, so it can never go stale
 *   (e.g. "confirm password" re-validates when "password" changes).
 * - A field's error is shown after it was blurred once, or after a submit attempt.
 * - Submitting focuses the first invalid field; re-entrant submits are ignored.
 * - Field order (from `initialValues`) drives the keyboard "next" chain.
 */
export function useForm<V extends Values>({
  initialValues,
  schema,
  onSubmit,
  fallbackError = 'Something went wrong. Please try again.',
  trustErrorMessages = true,
}: UseFormOptions<V>) {
  const order = useMemo(() => Object.keys(initialValues) as (keyof V & string)[], [initialValues]);

  const [values, setValues] = useState<V>(initialValues);
  const valuesRef = useRef<V>(initialValues);
  const [touched, setTouched] = useState<Partial<Record<keyof V, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<FieldErrors<V>>({});
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitCount, setSubmitCount] = useState(0);
  const [isSubmitting, setSubmitting] = useState(false);

  const inputs = useRef<Partial<Record<keyof V, TextInputInstance | null>>>({});
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const allErrors = useMemo(() => validateFields(schema, values), [schema, values]);
  const isValid = Object.keys(allErrors).length === 0;

  const errors = useMemo(() => {
    const visible: FieldErrors<V> = {};
    for (const name of order) {
      const message = serverErrors[name] ?? ((touched[name] || submitCount > 0) ? allErrors[name] : undefined);
      if (message) visible[name] = message;
    }
    return visible;
  }, [allErrors, order, serverErrors, submitCount, touched]);

  const setValue = useCallback((name: keyof V & string, value: string) => {
    valuesRef.current = { ...valuesRef.current, [name]: value };
    setValues(valuesRef.current);
    setSubmitError(undefined);
    setServerErrors(prev => {
      if (!(name in prev)) return prev;
      const rest = { ...prev };
      delete rest[name];
      return rest as FieldErrors<V>;
    });
  }, []);

  const setFieldError = useCallback((name: keyof V & string, message: string) => {
    setServerErrors(prev => ({ ...prev, [name]: message }));
    inputs.current[name]?.focus();
  }, []);

  const reset = useCallback(() => {
    valuesRef.current = initialValues;
    setValues(initialValues);
    setTouched({});
    setServerErrors({});
    setSubmitError(undefined);
    setSubmitCount(0);
  }, [initialValues]);

  const submit = useCallback(async () => {
    if (inFlight.current) return;
    setSubmitCount(count => count + 1);
    setSubmitError(undefined);

    const current = valuesRef.current;
    const found = validateFields(schema, current);
    const firstInvalid = order.find(name => found[name]);
    if (firstInvalid) {
      inputs.current[firstInvalid]?.focus();
      return;
    }

    inFlight.current = true;
    setSubmitting(true);
    try {
      await onSubmitRef.current(current, { setFieldError, setSubmitError, reset });
    } catch (error) {
      if (mounted.current) {
        setSubmitError(getErrorMessage(error, fallbackError, { trustMessage: trustErrorMessages }));
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }, [fallbackError, order, reset, schema, setFieldError, trustErrorMessages]);

  /** Spread onto <FormField/> (or any TextInput): value, handlers, error, ref and keyboard chain. */
  const bind = useCallback(
    (name: keyof V & string) => {
      const index = order.indexOf(name);
      const isLast = index === order.length - 1;
      return {
        value: values[name],
        error: errors[name],
        onChangeText: (text: string) => setValue(name, text),
        onBlur: () => setTouched(prev => (prev[name] ? prev : { ...prev, [name]: true })),
        ref: (node: TextInputInstance | null) => {
          inputs.current[name] = node;
        },
        returnKeyType: isLast ? ('done' as const) : ('next' as const),
        blurOnSubmit: isLast,
        onSubmitEditing: () => {
          if (isLast) void submit();
          else inputs.current[order[index + 1]]?.focus();
        },
      };
    },
    [errors, order, setValue, submit, values],
  );

  return { values, errors, isValid, isSubmitting, submitError, submit, bind, setValue, setFieldError, setSubmitError, reset };
}
