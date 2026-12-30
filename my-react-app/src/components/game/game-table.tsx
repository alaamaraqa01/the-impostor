import type { CSSProperties, ReactNode } from "react";
import { Check, Crown } from "lucide-react";
import type { LiveReaction } from "../../hooks/use-reactions";
import useNarrowScreen from "../../hooks/use-narrow-screen";
import type { Player } from "../../types/player";
import Person, { type Pose } from "../shared/person";
import { t, type Language } from "../../lib/i18n";
import { seatPlaces, tableShape } from "../../lib/seating";

interface GameTableProps {
  language: Language;
  players: Player[];
  /** Marked as "You" and seated at the front. Null when the screen belongs to the whole table. */
  viewerId: string | null;
  askerId?: string | null;
  targetId?: string | null;
  selectedId?: string | null;
  speakingIds?: string[];
  reactions?: LiveReaction[];
  selectableIds?: string[];
  onSelectPlayer?: (playerId: string) => void;
  /** Chairs still free, shown in the lobby. */
  emptySeats?: number;
  showReady?: boolean;
  /** What lies in the middle of the table. */
  children: ReactNode;
}

export default function GameTable({
  language,
  players,
  viewerId,
  askerId = null,
  targetId = null,
  selectedId = null,
  speakingIds = [],
  reactions = [],
  selectableIds = [],
  onSelectPlayer,
  emptySeats = 0,
  showReady = false,
  children,
}: GameTableProps) {
  const count = players.length + emptySeats;
  const narrow = useNarrowScreen();
  const places = seatPlaces(count, narrow);
  const front = Math.max(0, players.findIndex((player) => player.id === viewerId));

  const seatPlace = (index: number) => {
    const seat = places[(index - front + count) % count];
    return {
      className: seat.behind ? "is-behind" : "",
      style: {
        "--x": `${seat.x}%`,
        "--y": `${seat.y}%`,
        "--seat": `${seat.width}cqw`,
        "--label": `${seat.label}cqw`,
        zIndex: seat.layer,
      } as CSSProperties,
    };
  };

  return (
    <div className={`game-table-stage is-${tableShape(count, narrow)}`}>
      <div className="game-table-rim" />
      <div className="game-table-surface">
        <div className="game-table-center">{children}</div>
      </div>

      {players.map((player, index) => {
        const place = seatPlace(index);
        const isAsker = player.id === askerId;
        const isTarget = player.id === targetId;
        const isSelected = player.id === selectedId;
        const canSelect = Boolean(onSelectPlayer) && selectableIds.includes(player.id);
        const reaction = reactions.findLast((item) => item.userId === player.id);
        const pose: Pose = isAsker ? "asking" : isTarget ? "asked" : "idle";
        const className = [
          "game-player-seat",
          place.className,
          player.id === viewerId && "is-you",
          isAsker && "is-asking",
          isTarget && "is-answering",
          isSelected && "is-selected",
          speakingIds.includes(player.id) && "is-speaking",
          canSelect && "is-selectable",
          onSelectPlayer && !canSelect && "is-disabled",
        ]
          .filter(Boolean)
          .join(" ");

        const content = (
          <>
            <Person characterId={player.characterId} pose={pose} />
            {reaction && (
              <span key={reaction.id} className="reaction-bubble">
                {reaction.emoji}
              </span>
            )}
            <span className="game-player-label">
              <span className="game-player-name">
                {player.isHost && <Crown size={12} aria-label={t(language, "host")} />}
                <span className="truncate">{player.name}</span>
                {showReady && player.isReady && <Check size={14} aria-label={t(language, "ready")} />}
              </span>
              {isAsker && <Tag tone="ask">{t(language, "asking")}</Tag>}
              {isTarget && <Tag tone="asked">{t(language, "asked")}</Tag>}
              {isSelected && <Tag tone="gold">{t(language, "selected")}</Tag>}
              {player.id === viewerId && !isAsker && !isTarget && <Tag tone="gold">{t(language, "you")}</Tag>}
            </span>
          </>
        );

        return canSelect ? (
          <button
            key={player.id}
            type="button"
            className={className}
            style={place.style}
            aria-pressed={isSelected || isTarget}
            onClick={() => onSelectPlayer?.(player.id)}
          >
            {content}
          </button>
        ) : (
          <div key={player.id} className={className} style={place.style}>
            {content}
          </div>
        );
      })}

      {Array.from({ length: emptySeats }, (_, index) => {
        const place = seatPlace(players.length + index);
        return (
          <div key={`empty-${index}`} className={`game-player-seat is-empty ${place.className}`} style={place.style}>
            <svg viewBox="0 0 120 180" className="person" aria-hidden="true">
              <g className="person-chair">
                <path d="M36 128 L31 171 M84 128 L89 171" fill="none" strokeWidth="5" strokeLinecap="round" />
                <rect x="29" y="64" width="62" height="64" rx="13" />
                <rect x="27" y="120" width="66" height="12" rx="6" />
              </g>
            </svg>
          </div>
        );
      })}
    </div>
  );
}

function Tag({ tone, children }: { tone: "gold" | "ask" | "asked"; children: ReactNode }) {
  return <span className={`seat-tag is-${tone}`}>{children}</span>;
}
