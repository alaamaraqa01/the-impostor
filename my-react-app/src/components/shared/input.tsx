import { useId, type InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export default function Input({
  label,
  error,
  id,
  className = "",
  ...props
}: InputProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;

  return (
    <div className="flex w-full flex-col gap-2">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-[var(--gold-soft)]">
          {label}
        </label>
      )}

      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-error` : undefined}
        className={`w-full rounded-2xl border bg-[var(--bg-elevated)] px-4 py-3 text-[var(--text)] outline-none transition placeholder:text-[#7c86a3] ${
          error
            ? "border-[var(--danger)] focus:border-[var(--danger)] focus:shadow-[0_0_0_4px_rgba(251,113,133,0.16)]"
            : "border-[rgba(255,122,89,0.34)] focus:border-[var(--gold)] focus:shadow-[0_0_0_4px_rgba(255,122,89,0.12)]"
        } ${className}`}
        {...props}
      />

      {error && <p id={`${inputId}-error`} className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}
