import { EyeOff } from "lucide-react";
import { t, type Language } from "../../lib/i18n";

/** Covers the screen while one player's action is saved, so neither their card nor their name shows again. */
export default function PassPlayCover({ language }: { language: Language }) {
  return (
    <section
      role="status"
      className="panel mx-auto mt-8 grid min-h-[27rem] w-full max-w-2xl place-content-center justify-items-center gap-4 p-8 text-center"
    >
      <EyeOff size={48} className="text-[var(--gold-soft)]" aria-hidden="true" />
      <p className="text-xl font-bold text-[var(--text)]">{t(language, "hidden")}</p>
    </section>
  );
}
