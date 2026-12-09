const CHECKS = [
  { label: '8+ characters', test: value => value.length >= 8 },
  { label: 'Uppercase letter', test: value => /[A-Z]/.test(value) },
  { label: 'Lowercase letter', test: value => /[a-z]/.test(value) },
  { label: 'Number', test: value => /\d/.test(value) },
  { label: 'Special character', test: value => /[^A-Za-z0-9]/.test(value) },
];

const LEVELS = [
  { label: 'Weak', barClass: 'bg-danger-600', textClass: 'text-danger-700' },
  { label: 'Fair', barClass: 'bg-warning-600', textClass: 'text-warning-700' },
  { label: 'Good', barClass: 'bg-primary-600', textClass: 'text-primary-700' },
  { label: 'Strong', barClass: 'bg-success-600', textClass: 'text-success-700' },
];

export function evaluatePasswordStrength(password = '') {
  const passed = CHECKS.filter(check => check.test(password)).length;
  const levelIdx = passed <= 2 ? 0 : passed === 3 ? 1 : passed === 4 ? 2 : 3;
  const percent = Math.round((passed / CHECKS.length) * 100);
  return { passed, total: CHECKS.length, percent, ...LEVELS[levelIdx] };
}

export function PasswordStrengthMeter({ password = '' }) {
  if (!password) return null;

  const strength = evaluatePasswordStrength(password);

  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="text-ink-muted">Password strength</span>
        <span className={`font-medium ${strength.textClass}`}>{strength.label}</span>
      </div>
      <div
        role="progressbar"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={strength.percent}
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
      >
        <div
          className={`h-full transition-all duration-200 ${strength.barClass}`}
          style={{ width: `${strength.percent}%` }}
        />
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-muted">
        {CHECKS.map(check => {
          const met = check.test(password);
          return (
            <li key={check.label} className={met ? 'text-success-700 font-medium' : ''}>
              {met ? '✓' : '•'} {check.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default PasswordStrengthMeter;
