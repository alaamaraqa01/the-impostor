import { useEffect, useState } from "react";
import { REACTION_EMOJIS } from "../../lib/validation";
import { t, type Language } from "../../lib/i18n";

interface ReactionBarProps {
  language: Language;
  onReact: (emoji: string) => void;
}

// The server accepts one reaction every two seconds.
const COOLDOWN_MS = 2200;

export default function ReactionBar({ language, onReact }: ReactionBarProps) {
  const [cooling, setCooling] = useState(false);

  useEffect(() => {
    if (!cooling) return;
    const timer = window.setTimeout(() => setCooling(false), COOLDOWN_MS);
    return () => window.clearTimeout(timer);
  }, [cooling]);

  return (
    <div className="mt-5 flex flex-wrap justify-center gap-1.5 sm:gap-2">
      {REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          className="reaction-button"
          disabled={cooling}
          onClick={() => {
            setCooling(true);
            onReact(emoji);
          }}
          aria-label={`${t(language, "sendReaction")} ${emoji}`}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
