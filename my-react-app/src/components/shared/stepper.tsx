import { Minus, Plus } from "lucide-react";

interface StepperProps {
  title: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}

const BUTTON =
  "grid h-12 w-12 place-items-center rounded-2xl border border-[rgba(255,122,89,0.5)] text-[var(--text)] transition hover:bg-[rgba(255,122,89,0.12)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35";

export default function Stepper({
  title,
  hint,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
}: StepperProps) {
  return (
    <section className="panel flex flex-col p-5" role="group" aria-label={title}>
      <h2 className="text-lg font-bold text-[var(--text)]">{title}</h2>
      {hint && <p className="mt-1 text-sm text-[var(--muted)]">{hint}</p>}
      <div className="mt-auto flex items-center justify-between gap-4 pt-4">
        <button
          type="button"
          className={BUTTON}
          aria-label={`${title} -${step}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - step))}
        >
          <Minus size={20} />
        </button>
        <output className="text-4xl font-black tabular-nums text-[var(--text)]" dir="ltr">
          {value}
          <span className="text-lg text-[var(--muted)]">{suffix}</span>
        </output>
        <button
          type="button"
          className={BUTTON}
          aria-label={`${title} +${step}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + step))}
        >
          <Plus size={20} />
        </button>
      </div>
    </section>
  );
}
