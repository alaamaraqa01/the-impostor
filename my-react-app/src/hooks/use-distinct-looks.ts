import { useEffect, useRef } from "react";
import type { Player } from "../types/player";
import { distinctLook } from "../types/session";

/**
 * Everybody joins with the same look. This gives a player who still has it another one, once,
 * if somebody seated earlier wears it too. A look chosen by hand is never replaced.
 */
export default function useDistinctLooks(
  players: Player[],
  /** The seats this device may dress. */
  ownSeatIds: string[],
  onSetCharacter: (characterId: string, playerId?: string) => void
) {
  const handled = useRef(new Set<string>());

  useEffect(() => {
    const looks = players.map((player) => player.characterId);
    for (const [index, player] of players.entries()) {
      if (!ownSeatIds.includes(player.id) || handled.current.has(player.id)) continue;
      const look = distinctLook(looks, index);
      if (!look) continue;
      handled.current.add(player.id);
      onSetCharacter(look, player.id);
      return; // The next seat follows once this change has arrived.
    }
  }, [players, ownSeatIds, onSetCharacter]);
}
