import { useState } from "react";
import Button from "../shared/button";
import { t, type Language } from "../../lib/i18n";

/** The rules in four lines, plus how points work. Used on the home screen and during a match. */
export default function HelpPanel({ language, label = "help" }: { language: Language; label?: "help" | "howToPlay" }) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        {t(language, open ? "helpHide" : label)}
      </Button>
      {open && (
        <div className="panel phase-enter mt-3 p-5">
          <ol className="list-decimal space-y-2 ps-5 text-[var(--body)]">
            <li>{t(language, "how1")}</li>
            <li>{t(language, "how2")}</li>
            <li>{t(language, "how3")}</li>
            <li>{t(language, "how4")}</li>
          </ol>
          <p className="mt-4 font-semibold text-[var(--text)]">{t(language, "scoringTitle")}</p>
          <p className="mt-1 text-sm text-[var(--muted)]">{t(language, "scoringBody")}</p>
        </div>
      )}
    </div>
  );
}
