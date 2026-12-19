import * as yup from 'yup';

export type FieldErrors<V extends object> = Partial<Record<keyof V & string, string>>;

/** Runs a yup schema and returns the first message per field (empty object when valid). */
export function validateFields<V extends Record<string, string>>(
  schema: yup.AnyObjectSchema,
  values: V,
): FieldErrors<V> {
  try {
    schema.validateSync(values, { abortEarly: false });
    return {};
  } catch (error) {
    if (!(error instanceof yup.ValidationError)) throw error;
    const fields: Record<string, string> = {};
    for (const issue of error.inner.length ? error.inner : [error]) {
      if (issue.path && !fields[issue.path]) fields[issue.path] = issue.message;
    }
    return fields as FieldErrors<V>;
  }
}
