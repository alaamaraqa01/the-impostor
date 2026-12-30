import Button from "../shared/button";
import { t, type Language } from "../../lib/i18n";

interface HostDecisionPanelProps {
  language: Language;
  canDecide: boolean;
  deciding: boolean;
  onDecide: (startRound3: boolean) => void;
}

export default function HostDecisionPanel({
  language,
  canDecide,
  deciding,
  onDecide,
}: HostDecisionPanelProps) {
  return (
    <section className="panel phase-enter mx-auto mt-6 w-full max-w-2xl p-6 text-center">
      {canDecide ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button fullWidth onClick={() => onDecide(true)} disabled={deciding}>
            {t(language, "decisionRound3")}
          </Button>
          <Button fullWidth variant="outline" onClick={() => onDecide(false)} disabled={deciding}>
            {t(language, "decisionFinish")}
          </Button>
        </div>
      ) : (
        <p className="text-[var(--body)]">{t(language, "decisionStatus")}</p>
      )}
    </section>
  );
}
