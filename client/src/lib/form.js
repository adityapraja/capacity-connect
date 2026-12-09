'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

/**
 * React Hook Form + Zod helper configured for Capacity Connect forms (Agent.md §7).
 */
export function useZodForm(schema, options = {}) {
  return useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    ...options,
  });
}

/**
 * Maps API.md §4 error envelope details (`error.details: [{ field, message }]`)
 * onto React Hook Form field errors and returns a general error message.
 */
export function applyServerValidationErrors(err, setError) {
  const payload = err?.response?.data?.error || err?.error || err;
  const details = Array.isArray(payload?.details) ? payload.details : [];

  if (typeof setError === 'function') {
    for (const item of details) {
      if (item?.field && item?.message) {
        setError(item.field, { type: 'server', message: item.message });
      }
    }
  }

  return payload?.message || 'Something went wrong. Please check your input.';
}
