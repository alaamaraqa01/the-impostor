import { supabase } from "../lib/supabase";
import type { LiveGameState } from "../types/game";
import { call } from "./api";
import { loadPhaseData, loadRoom, loadVoting } from "./load";
import { isSelectionPhase, isVotingPhase, turnKey } from "./phases";
import type { RoomStore } from "./store";

// Realtime can miss events on a poor connection, so the room is re-read now and then.
const RESYNC_INTERVAL_MS = 10_000;
// Votes are secret, so they are not in Realtime. Only their count is polled.
const VOTING_POLL_MS = 2_000;

// Topics must be unique: reusing one while its old channel is still closing fails.
let channelSequence = 0;

/** Keeps the store equal to the room in the database. Returns the function that stops it. */
export function connectRoom(store: RoomStore, roomId: string) {
  let active = true;
  let subscribedBefore = false;
  const channelId = `${roomId}-${++channelSequence}`;

  const reload = () => {
    if (active) void loadRoom(store);
  };

  const resync = () => {
    const { isSavingSelection, isConfirmingSelection } = store.get();
    if (document.visibilityState === "visible" && !isSavingSelection && !isConfirmingSelection) {
      reload();
    }
  };

  const onLiveState = (next: LiveGameState) => {
    const isSameTurn = turnKey(store.get().liveState) === turnKey(next);
    store.cancel("live");
    store.applyLiveState(next);
    // Within one turn only the chosen player changes, and the event already carries that.
    if (!isSelectionPhase(next.phase) || !isSameTurn || store.get().candidates.length === 0) {
      void loadPhaseData(store);
    }
  };

  /** A change to a known seat is shown at once; the reload after it only confirms it. */
  const onPlayer = (payload: { eventType: string; new: unknown }) => {
    if (!active) return;
    if (payload.eventType === "UPDATE") {
      const row = payload.new as { id: string; display_name: string; is_ready: boolean; character_id: string | null };
      store.set({
        players: store.get().players.map((player) =>
          player.rowId === row.id
            ? { ...player, name: row.display_name, isReady: row.is_ready, characterId: row.character_id ?? "mask" }
            : player
        ),
      });
    }
    reload();
  };

  const players = supabase
    .channel(`room-players-${channelId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "players", filter: `room_id=eq.${roomId}` },
      onPlayer
    )
    // Deletes carry only the primary key, so a room_id filter never matches them.
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "players" }, (payload) => {
      const { id } = payload.old as { id?: string };
      if (!id || store.get().players.some((player) => player.rowId === id)) reload();
    })
    .subscribe((status, error) => {
      if (!active) return;
      if (error) console.error("Players channel error:", error);
      if (status === "SUBSCRIBED") {
        store.set({ connectionStatus: "connected" });
        if (subscribedBefore) resync();
        subscribedBefore = true;
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        store.set({ connectionStatus: "reconnecting" });
      }
    });

  const room = supabase
    .channel(`room-status-${channelId}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
      reload
    )
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "rooms" }, (payload) => {
      if (active && (payload.old as { id?: string }).id === roomId) store.closeRoom("The host left, so the room is closed.");
    })
    .subscribe((_status, error) => {
      if (error) console.error("Room status channel error:", error);
    });

  const liveState = supabase
    .channel(`room-game-state-${channelId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "game_live_state", filter: `room_id=eq.${roomId}` },
      (payload) => {
        if (!active) return;
        if (payload.eventType === "DELETE") {
          store.cancel("live");
          store.applyLiveState(null);
        } else {
          onLiveState(payload.new as LiveGameState);
        }
      }
    )
    .subscribe((status, error) => {
      if (error) console.error("Game state channel error:", error);
      // Catch anything that changed between the first read and the subscription.
      if (active && status === "SUBSCRIBED") resync();
    });

  const votingPoll = window.setInterval(() => {
    if (isVotingPhase(store.get().liveState?.phase)) void loadVoting(store);
  }, VOTING_POLL_MS);
  const resyncTimer = window.setInterval(resync, RESYNC_INTERVAL_MS);
  document.addEventListener("visibilitychange", resync);
  window.addEventListener("online", resync);

  reload();

  return () => {
    active = false;
    window.clearInterval(votingPoll);
    window.clearInterval(resyncTimer);
    document.removeEventListener("visibilitychange", resync);
    window.removeEventListener("online", resync);
    store.cancel("room", "live", "game", "selection", "voting", "guess", "words");
    for (const channel of [players, room, liveState]) void supabase.removeChannel(channel);
  };
}

/** Timers use the server's clock, so a device with a wrong clock still counts correctly. */
export async function syncClock(store: RoomStore) {
  const sentAt = Date.now();
  try {
    const serverTime = await call<string>("server_now");
    store.set({ clockOffsetMs: Date.parse(serverTime) - (sentAt + Date.now()) / 2 });
  } catch (error) {
    console.warn("Could not read the server clock:", error);
  }
}

/** Hands the Pass & Play device to another seat and loads what that seat may see. */
export function changeActor(store: RoomStore, id: string | null) {
  if (store.get().actorUserId === id) return;
  if (store.get().sessionSettings.gameMode !== "pass_play") return store.set({ actorUserId: id });

  store.setActor(id);
  // Loads the role as well, because setActor has just forgotten it.
  void loadPhaseData(store);
}
