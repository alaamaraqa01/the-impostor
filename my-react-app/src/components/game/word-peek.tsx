import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import Button from "../shared/button";
import type { GameState } from "../../types/game";
import { t, type Language } from "../../lib/i18n";

interface WordPeekProps {
  language: Language;
  gameState: GameState;
}

const VISIBLE_MS = 4000;

/** Players forget their word mid-match. Shows it briefly, then hides it from neighbours. */
export default function WordPeek({ language, gameState }: WordPeekProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [visible]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" aria-pressed={visible} onClick={() => setVisible((now) => !now)}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        {t(language, visible ? "peekHide" : "peekWord")}
      </Button>
      {visible && (
        <strong
          role="status"
          className={gameState.isImpostor ? "text-[var(--impostor)]" : "text-[var(--text)]"}
        >
          {gameState.isImpostor ? t(language, "youAreImpostor") : gameState.secretWord}
        </strong>
      )}
    </div>
  );
}
