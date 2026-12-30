import Button from "../shared/button";
import type { SelectionCandidate, SelectionStatus } from "../../types/game";
import type { Player } from "../../types/player";
import { t, tf, type Language } from "../../lib/i18n";

interface SelectionPanelProps {
  language: Language;
  round: 2 | 3;
  players: Player[];
  asker: Player | undefined;
  isMyTurn: boolean;
  viewerId: string | null;
  candidates: SelectionCandidate[];
  status: SelectionStatus | null;
  selectedId: string | null;
  saved: boolean;
  saving: boolean;
  confirming: boolean;
  onSelect: (playerId: string) => void;
  onConfirm: () => void;
}

export default function SelectionPanel({
  language,
  round,
  players,
  asker,
  isMyTurn,
  viewerId,
  candidates,
  status,
  selectedId,
  saved,
  saving,
  confirming,
  onSelect,
  onConfirm,
}: SelectionPanelProps) {
  const eligible = new Set(candidates.map((candidate) => candidate.user_id));
  const rule = round === 2 ? "selectionRule2" : "selectionRule3";

  return (
    <section className="panel phase-enter mx-auto mt-6 w-full max-w-2xl p-6">
      {status && (
        <p className="mb-2 text-sm text-[var(--muted)]">
          {t(language, "selectionDone")}:{" "}
          <span dir="ltr">
            {status.selected_count} / {status.total_players}
          </span>
        </p>
      )}

      {!isMyTurn ? (
        <h2 className="text-xl font-bold text-[var(--text)]">
          {tf(language, "selectionWait", { name: asker?.name ?? "..." })}
        </h2>
      ) : (
        <>
          <h2 className="text-xl font-bold text-[var(--text)]">{t(language, "selectionYou")}</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">{t(language, rule)}</p>

          {candidates.length === 0 ? (
            <p className="mt-5 text-sm text-[var(--gold-soft)]">{t(language, "noCandidates")}</p>
          ) : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {players
                .filter((player) => player.id !== viewerId)
                .map((player) => {
                  const canPick = eligible.has(player.id);
                  const isSelected = selectedId === player.id;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelect(player.id)}
                      disabled={!canPick || saving || confirming}
                      className={`option-card ${isSelected ? "is-selected" : ""}`}
                    >
                      <span className="min-w-0 truncate font-semibold">{player.name}</span>
                      <span className="text-sm text-[var(--muted)]">
                        {isSelected
                          ? t(language, "selected")
                          : canPick
                            ? t(language, "choose")
                            : t(language, round === 2 ? "askedInRound1" : "wait")}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}

          <Button
            fullWidth
            className="mt-5"
            onClick={onConfirm}
            disabled={!selectedId || !saved || saving || confirming}
          >
            {saving || confirming ? t(language, "saving") : t(language, "confirm")}
          </Button>
        </>
      )}
    </section>
  );
}
