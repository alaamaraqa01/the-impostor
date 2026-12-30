import Person from "../shared/person";
import { t, tf, type Language } from "../../lib/i18n";
import { CHARACTERS } from "../../types/session";

interface CharacterPickerProps {
  language: Language;
  selectedId?: string;
  /** Set in Pass & Play, where the host dresses every seat. */
  seatName?: string;
  onSelect: (characterId: string) => void;
}

export default function CharacterPicker({ language, selectedId, seatName, onSelect }: CharacterPickerProps) {
  return (
    <section className="panel p-5">
      <h2 className="font-semibold text-[var(--text)]">
        {seatName ? tf(language, "characterFor", { name: seatName }) : t(language, "chooseCharacter")}
      </h2>
      {seatName && <p className="mt-1 text-sm text-[var(--muted)]">{t(language, "characterSeatHint")}</p>}
      <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10 lg:grid-cols-5 xl:grid-cols-10">
        {CHARACTERS.map((character) => (
          <button
            key={character.id}
            type="button"
            onClick={() => onSelect(character.id)}
            aria-label={character.label}
            aria-pressed={selectedId === character.id}
            className={`character-option ${selectedId === character.id ? "is-selected" : ""}`}
          >
            <Person characterId={character.id} />
          </button>
        ))}
      </div>
    </section>
  );
}
