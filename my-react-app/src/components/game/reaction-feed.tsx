import type { LiveReaction } from "../../hooks/use-reactions";
import type { Player } from "../../types/player";

interface ReactionFeedProps {
  reactions: LiveReaction[];
  players: Player[];
}

/** Who reacted with what. Stays on screen wherever the page is scrolled. */
export default function ReactionFeed({ reactions, players }: ReactionFeedProps) {
  return (
    <div className="reaction-feed" role="status">
      {reactions.slice(-3).map((reaction) => (
        <p key={reaction.id} className="reaction-toast">
          <span className="text-2xl">{reaction.emoji}</span>
          <strong className="truncate">
            {players.find((player) => player.id === reaction.userId)?.name ?? ""}
          </strong>
        </p>
      ))}
    </div>
  );
}
