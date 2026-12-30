import { useState } from "react";
import Button from "../shared/button";
import Person from "../shared/person";
import type { Player } from "../../types/player";
import { t, tf, type Language } from "../../lib/i18n";

interface GuessPanelProps {
  language: Language;
  /** Named for the whole table on a shared device. Empty when everyone has their own. */
  impostors: Player[];
  /** Whether this screen may pick the word. */
  isGuesser: boolean;
  hasGuessed: boolean;
  options: string[];
  submitting: boolean;
  onSubmit: (word: string) => void;
}

export default function GuessPanel({
  language,
  impostors,
  isGuesser,
  hasGuessed,
  options,
  submitting,
  onSubmit,
}: GuessPanelProps) {
  const [word, setWord] = useState("");
  const names = impostors.map((player) => player.name).join(language === "ar" ? " و " : " & ");

  return (
    <section className="panel phase-enter mx-auto mt-6 w-full max-w-2xl p-6 text-center sm:p-8">
      {impostors.length > 0 && (
        <div className="mb-6">
          <div className="flex flex-wrap justify-center gap-3">
            {impostors.map((player) => (
              <div key={player.id} className={impostors.length > 3 ? "w-12" : "w-20"}>
                <Person characterId={player.characterId} />
              </div>
            ))}
          </div>
          <h2 className="mt-3 text-3xl font-black text-[var(--impostor)]">
            {tf(language, impostors.length > 1 ? "impostorsAre" : "impostorIs", { name: names })}
          </h2>
        </div>
      )}
      {!isGuesser ? (
        <p className="text-lg text-[var(--body)]">{t(language, "guessWait")}</p>
      ) : hasGuessed ? (
        <p role="status" className="text-[var(--gold-soft)]">{t(language, "guessSent")}</p>
      ) : options.length === 0 ? (
        <p role="status" className="text-[var(--muted)]">{t(language, "guessLoading")}</p>
      ) : (
        <>
          <h3 className="text-xl font-bold text-[var(--text)]">
            {impostors.length > 0 ? tf(language, "guessPickNamed", { name: names }) : t(language, "guessPick")}
          </h3>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={word === option}
                onClick={() => setWord(option)}
                disabled={submitting}
                className={`option-card ${word === option ? "is-selected" : ""}`}
              >
                <span className="font-semibold">{option}</span>
                {word === option && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
          <Button
            fullWidth
            className="mt-5"
            onClick={() => onSubmit(word)}
            disabled={!options.includes(word) || submitting}
          >
            {submitting ? t(language, "wait") : t(language, "guessSubmit")}
          </Button>
        </>
      )}
    </section>
  );
}
