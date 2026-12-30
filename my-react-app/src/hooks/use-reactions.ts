import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { isAllowedReaction } from "../lib/validation";

// Joining a topic again while its old channel is still closing silently does nothing.
let channelSequence = 0;

export interface LiveReaction {
  id: string;
  userId: string;
  emoji: string;
}

// Long enough to notice from anywhere on the page.
const VISIBLE_MS = 4000;

export default function useReactions(roomId: string | null, userId: string | null) {
  const [reactions, setReactions] = useState<LiveReaction[]>([]);
  const lastSentRef = useRef(0);
  const timersRef = useRef(new Set<number>());

  const show = useCallback((reaction: LiveReaction) => {
    setReactions((current) => [...current.slice(-12), reaction]);
    const timer = window.setTimeout(() => {
      timersRef.current.delete(timer);
      setReactions((current) => current.filter((item) => item.id !== reaction.id));
    }, VISIBLE_MS);
    timersRef.current.add(timer);
  }, []);

  useEffect(() => {
    if (!roomId) {
      return;
    }

    const timers = timersRef.current;
    const channel = supabase
      .channel(`room-reactions-${roomId}-${++channelSequence}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "game_reactions",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            user_id?: string;
            emoji?: string;
          };
          if (!row.id || !row.user_id || !row.emoji || !isAllowedReaction(row.emoji)) {
            return;
          }
          // The sender already saw their own reaction when they tapped it.
          if (row.user_id === userId) return;
          show({ id: row.id, userId: row.user_id, emoji: row.emoji });
        }
      )
      .subscribe();

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
      setReactions([]);
      void supabase.removeChannel(channel);
    };
  }, [roomId, userId, show]);

  const sendReaction = useCallback(
    async (emoji: string) => {
      if (!roomId || !userId || !isAllowedReaction(emoji)) return;
      const now = Date.now();
      if (now - lastSentRef.current < 2000) return;
      lastSentRef.current = now;
      const id = `mine-${now}`;
      show({ id, userId, emoji });
      const { error } = await supabase.rpc("send_reaction", {
        p_room_id: roomId,
        p_emoji: emoji,
      });
      if (error) {
        // Nobody else saw it, so do not pretend they did.
        setReactions((current) => current.filter((item) => item.id !== id));
        console.error("Send reaction error:", error);
      }
    },
    [roomId, userId, show]
  );

  return { reactions, sendReaction };
}
