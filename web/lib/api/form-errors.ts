import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { isApiError } from './error';
import { messageFor } from './error-messages';


export function applyApiError<T extends FieldValues>(
  e: unknown,
  setError: UseFormSetError<T>,
  fieldFor: Partial<Record<string, Path<T>>> = {},
) {
  if (!isApiError(e)) {
    setError('root', { message: messageFor('NETWORK_ERROR') });
    return;
  }
  if (e.code === 'VALIDATION_ERROR' && e.details?.length) {
    for (const d of e.details) {
      setError(d.path.replace(/^body\./, '') as Path<T>, { message: d.message });
    }
    return;
  }
  const field = fieldFor[e.code];
  setError(field ?? 'root', { message: messageFor(e.code) });
}
