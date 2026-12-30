import Avatar from "../shared/avatar";
import type { Player } from "../../types/player";
import type { SessionRanking } from "../../types/session";
import { t, tf, type Language } from "../../lib/i18n";

interface LeaderboardProps {
  language: Language;
  rankings: SessionRanking[];
  players: Player[];
  viewerId: string | null;
}

const MEDALS: Record<number, string> = {
  1: "border-[var(--gold)]",
  2: "border-[#c0c6c0]",
  3: "border-[#b7834a]",
};

export default function Leaderboard({ language, rankings, players, viewerId }: LeaderboardProps) {
  return (
    <ol className="mt-3 space-y-2">
      {rankings.map((row) => (
        <li
          key={row.userId}
          className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-3 ${
            row.userId === viewerId ? "bg-[var(--gold)]/10" : "bg-[var(--bg-elevated)]"
          } ${MEDALS[row.rank] ?? "border-white/5"}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              name={row.displayName}
              characterId={players.find((player) => player.id === row.userId)?.characterId}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold text-[var(--text)]">
                <span dir="ltr">#{row.rank}</span> {row.displayName}
                {row.userId === viewerId ? ` · ${t(language, "you")}` : ""}
              </p>
              {row.games.length > 1 && (
                <p className="text-xs text-[var(--muted)]">
                  {row.games
                    .map((game) => tf(language, "gameShort", { game: game.game, points: game.points }))
                    .join(" · ")}
                </p>
              )}
            </div>
          </div>
          <strong className="text-xl tabular-nums text-[var(--gold-soft)]">{row.totalPoints}</strong>
        </li>
      ))}
    </ol>
  );
}
