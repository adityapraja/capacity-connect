'use client';

import { useFormStatus } from 'react-dom';
import { Button } from './Button.jsx';

/**
 * Submit button wired to React 19 useFormStatus() for Server Action & Form transitions.
 */
export function SubmitButton({ children, loading = false, disabled = false, ...props }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={loading || pending} disabled={disabled || pending} {...props}>
      {children}
    </Button>
  );
}

export default SubmitButton;
