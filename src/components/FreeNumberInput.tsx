import { useEffect, useState } from 'react';

interface FreeNumberInputProps {
  value: number;
  onChangeNumber: (next: number) => void;
  step?: string | number;
  minValid?: number;
  allowZero?: boolean;
  className?: string;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
}

export function FreeNumberInput({
  value,
  onChangeNumber,
  step = 'any',
  minValid = 0.01,
  allowZero = false,
  className = '',
  placeholder,
  ariaLabel,
  disabled = false,
  onFocus,
  onBlur,
}: FreeNumberInputProps) {
  const formatVal = (v: number) => (Number.isFinite(v) ? String(v) : '');
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatVal(value));

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatVal(value));
    }
  }, [value, isFocused]);

  const tryCommit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    if (allowZero ? parsed >= 0 : parsed >= minValid) {
      onChangeNumber(parsed);
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      data-step={step}
      value={draft}
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
      onFocus={(e) => {
        setIsFocused(true);
        e.currentTarget.select();
        onFocus?.();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        // Allow free typing of digits, decimal point, and optional leading minus when allowZero
        if (raw === '' || /^-?\d*\.?\d*$/.test(raw)) {
          setDraft(raw);
          tryCommit(raw);
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        const trimmed = draft.trim();
        const parsed = Number(trimmed);
        const valid =
          trimmed !== '' &&
          Number.isFinite(parsed) &&
          (allowZero ? parsed >= 0 : parsed >= minValid);
        if (valid) {
          onChangeNumber(parsed);
          setDraft(String(parsed));
        } else {
          setDraft(formatVal(value));
        }
        onBlur?.();
      }}
      className={className}
    />
  );
}
