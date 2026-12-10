'use client';

import { forwardRef } from 'react';

export const Progress = forwardRef(
  ({ className, value = 0, label = 'Progress', ...props }, ref) => {
    const safeValue = Math.min(100, Math.max(0, Number(value) || 0));
    return (
      <div
        ref={ref}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(safeValue)}
        className={`relative h-2 w-full overflow-hidden rounded-full bg-surface-subtle ${className || ''}`}
        {...props}
      >
        <div
          className="h-full bg-primary-600 transition-all duration-300 ease-out"
          style={{ width: `${safeValue}%` }}
        />
      </div>
    );
  }
);

Progress.displayName = 'Progress';

export default Progress;
