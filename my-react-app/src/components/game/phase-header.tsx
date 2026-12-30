import { t, type Language } from "../../lib/i18n";
import type { LiveGameState } from "../../types/game";

interface PhaseHeaderProps {
  language: Language;
  phase: LiveGameState["phase"];
  round: number;
  title: string;
  instruction: string;
  timer: string | null;
  /** Share of the time left, from 0 to 1. */
  timeLeft: number | null;
  isWarning: boolean;
}

type Stage = "roles" | "1" | "2" | "3" | "final" | "guess" | "results";

function stageOf(phase: LiveGameState["phase"], round: number): Stage {
  if (phase === "role-reveal") return "roles";
  if (phase === "voting-final") return "final";
  if (phase === "impostor-guess") return "guess";
  if (phase === "results") return "results";
  if (phase === "host-decision") return "2";
  return String(round) as Stage;
}

export default function PhaseHeader({
  language,
  phase,
  round,
  title,
  instruction,
  timer,
  timeLeft,
  isWarning,
}: PhaseHeaderProps) {
  const current = stageOf(phase, round);
  // Round 3 is optional. Once the table skips it, it leaves the track.
  const skippedRound3 = (current === "final" || current === "guess") && round < 3;
  const stages: Stage[] = ["roles", "1", "2", "3", "final", "guess", "results"];
  const shown = stages.filter((stage) => !(stage === "3" && skippedRound3));
  const currentIndex = shown.indexOf(current);
  const label = (stage: Stage) =>
    stage === "roles"
      ? t(language, "stageRoles")
      : stage === "final"
        ? t(language, "stageFinal")
        : stage === "guess"
          ? t(language, "stageGuess")
          : stage === "results"
            ? t(language, "stageResults")
            : `${t(language, "round")} ${stage}`;

  return (
    <header className="panel mb-5 overflow-hidden px-5 py-4 sm:px-6">
      {current !== "results" && (
        <ol className="stage-track">
          {shown.map((stage, index) => (
            <li
              key={stage}
              aria-current={index === currentIndex ? "step" : undefined}
              className={index === currentIndex ? "is-current" : index < currentIndex ? "is-done" : ""}
            >
              <span>{label(stage)}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-black text-[var(--text)] sm:text-3xl">{title}</h1>
          <p className="mt-2 text-sm text-[var(--body)]">{instruction}</p>
        </div>
        {timer && (
          <p
            role="timer"
            className={`text-3xl font-black tabular-nums ${
              isWarning ? "is-urgent text-[var(--danger)]" : "text-[var(--gold-soft)]"
            }`}
            dir="ltr"
          >
            {timer}
          </p>
        )}
      </div>
      {timeLeft !== null && (
        <div className={`meter mt-4 ${isWarning ? "is-warning" : ""}`} aria-hidden="true">
          <span style={{ width: `${timeLeft * 100}%` }} />
        </div>
      )}
    </header>
  );
}
