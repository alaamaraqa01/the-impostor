import Button from "../shared/button";
import type { GameState } from "../../types/game";
import { t, type Language } from "../../lib/i18n";

interface RolePanelProps {
  language: Language;
  gameState: GameState;
  isPassPlay: boolean;
  confirmed: boolean;
  loading: boolean;
  onConfirm: () => void;
}

export default function RolePanel({
  language,
  gameState,
  isPassPlay,
  confirmed,
  loading,
  onConfirm,
}: RolePanelProps) {
  return (
    <section
      className={`role-card panel role-card-inner mx-auto mt-6 w-full max-w-2xl p-8 text-center ${
        gameState.isImpostor ? "is-impostor" : ""
      }`}
    >
      <p className="gold-label">{t(language, gameState.isImpostor ? "roleTitle" : "secretWord")}</p>
      {gameState.isImpostor ? (
        <h2 className="mt-4 text-4xl font-black text-[var(--impostor)]">
          {t(language, "youAreImpostor")}
        </h2>
      ) : (
        <h2 className="secret-word mt-4 text-4xl font-black text-[var(--text)] sm:text-5xl">
          {gameState.secretWord ?? "..."}
        </h2>
      )}
      <p className="mx-auto mt-5 max-w-md text-[var(--body)]">
        {t(language, gameState.isImpostor ? "impostorTip" : "wordTip")}
      </p>

      {confirmed ? (
        <p role="status" className="mt-6 text-[var(--gold-soft)]">{t(language, "roleWaiting")}</p>
      ) : (
        <Button fullWidth className="mt-6" onClick={onConfirm} disabled={loading}>
          {loading ? t(language, "wait") : t(language, isPassPlay ? "hideAndPass" : "seenRole")}
        </Button>
      )}
    </section>
  );
}
