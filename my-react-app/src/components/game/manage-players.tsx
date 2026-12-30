import { useState } from "react";
import Button from "../shared/button";
import Avatar from "../shared/avatar";
import type { Player } from "../../types/player";
import type { Language } from "../../lib/i18n";
import { t } from "../../lib/i18n";

interface ManagePlayersProps {
  players: Player[];
  language: Language;
  onRemovePlayer: (playerId: string) => void;
}

/** Lets the host free a table that is waiting for somebody who has gone. */
export default function ManagePlayers({
  players,
  language,
  onRemovePlayer,
}: ManagePlayersProps) {
  const [open, setOpen] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  return (
    <div>
      <Button
        variant="outline"
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
          setConfirmingId(null);
        }}
      >
        {t(language, "managePlayers")}
      </Button>
      {open && (
        <div className="panel phase-enter mt-3 space-y-3 p-4">
          <p className="text-sm text-[var(--muted)]">{t(language, "managePlayersHint")}</p>
          {players
            .filter((player) => !player.isHost)
            .map((player) => (
              <div key={player.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold text-[var(--text)]">
                  <Avatar name={player.name} characterId={player.characterId} size="sm" />
                  {player.name}
                </span>
                {confirmingId === player.id ? (
                  <span className="flex gap-2">
                    <Button
                      variant="danger"
                      onClick={() => {
                        setConfirmingId(null);
                        onRemovePlayer(player.id);
                      }}
                    >
                      {t(language, "confirmRemove")}
                    </Button>
                    <Button variant="outline" onClick={() => setConfirmingId(null)}>
                      {t(language, "stay")}
                    </Button>
                  </span>
                ) : (
                  <Button variant="outline" onClick={() => setConfirmingId(player.id)}>
                    {t(language, "remove")}
                  </Button>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
