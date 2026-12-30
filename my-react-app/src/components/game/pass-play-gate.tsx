import Button from "../shared/button";
import Person from "../shared/person";
import type { Player } from "../../types/player";
import { t, tf, type Language } from "../../lib/i18n";

interface PassPlayGateProps {
  language: Language;
  player: Player;
  onReveal: () => void;
}

export default function PassPlayGate({ language, player, onReveal }: PassPlayGateProps) {
  return (
    <section
      key={player.id}
      className="panel role-card-inner mx-auto mt-8 w-full max-w-2xl p-8 text-center"
    >
      <Person characterId={player.characterId} className="mx-auto h-48" />
      <p className="mt-5 text-[var(--body)]">{t(language, "passTo")}</p>
      <h1 className="mt-1 text-4xl font-black text-[var(--text)]">{player.name}</h1>
      <p className="mt-4 text-[var(--muted)]">{t(language, "privacyHint")}</p>
      <Button fullWidth className="mt-6" onClick={onReveal}>
        {tf(language, "revealRole", { name: player.name })}
      </Button>
    </section>
  );
}
