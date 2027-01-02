import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { call } from "../room/api";
import { nextPollMs } from "./rules";
import type { MafiaSettings, MafiaState } from "./types";

export interface MafiaSnapshot {
  state: MafiaState | null;
  /** Server clock minus this device's clock. */
  offsetMs: number;
  busy: boolean;
  error: string | null;
  connected: boolean;
}

// Topics must be unique: reusing one while its old channel is still closing fails.
let channelSequence = 0;

/**
 * One Mafia room as this device may see it. The database answers every player differently, so each change is a
 * signal to ask again, never data in itself. Asking also tells the others that this player is connected.
 */
export function createMafiaStore(roomId: string) {
  let snapshot: MafiaSnapshot = { state: null, offsetMs: 0, busy: false, error: null, connected: true };
  const listeners = new Set<() => void>();
  let timer = 0;
  let running = false;
  let loading: Promise<void> | null = null;
  let askAgain = false;

  const set = (patch: Partial<MafiaSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((listener) => listener());
  };

  const ask = async () => {
    const sentAt = Date.now();
    try {
      const state = await call<MafiaState>("mafia_get_state", { p_room_id: roomId });
      if (!running) return;
      const old = snapshot.state?.match;
      const moved = old?.phase !== state.match?.phase || old?.round !== state.match?.round;
      set({
        state,
        offsetMs: Date.parse(state.now) - (sentAt + Date.now()) / 2,
        connected: true,
        ...(moved && { error: null }),
      });
    } catch (error) {
      if (!running) return;
      console.warn("Mafia state:", error);
      set({ connected: false, ...(!snapshot.state && { error: friendlyError(error, "Could not load the room") }) });
    }
  };

  /** Asks now. Calls that arrive meanwhile share one further question, so answers never overtake each other. */
  const load = (): Promise<void> => {
    if (loading) {
      askAgain = true;
      return loading;
    }
    window.clearTimeout(timer);
    loading = (async () => {
      do {
        askAgain = false;
        await ask();
      } while (askAgain && running);
      loading = null;
      if (!running) return;
      const delay = snapshot.connected
        ? nextPollMs(snapshot.state?.match ?? null, Date.now() + snapshot.offsetMs)
        : 3_000;
      timer = window.setTimeout(() => void load(), delay);
    })();
    return loading;
  };

  const start = () => {
    running = true;
    const refresh = () => void load();
    const channel = supabase.channel(`mafia-${roomId}-${++channelSequence}`);
    for (const table of ["mafia_matches", "mafia_settings"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `room_id=eq.${roomId}` }, refresh);
    }
    channel.subscribe((status) => {
      if (running && status === "SUBSCRIBED") refresh();
    });
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      running = false;
      window.clearTimeout(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      void supabase.removeChannel(channel);
    };
  };

  const act = async (fallback: string, name: string, args: Record<string, unknown> = {}) => {
    if (snapshot.busy) return false;
    set({ busy: true, error: null });
    try {
      await call(name, { p_room_id: roomId, ...args });
      await load();
      return true;
    } catch (error) {
      console.warn(`${fallback}:`, error);
      await load();
      set({ error: friendlyError(error, fallback) });
      return false;
    } finally {
      set({ busy: false });
    }
  };

  return {
    get: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start,
    refresh: () => void load(),
    actions: {
      start: () => act("Failed to start game", "mafia_start"),
      backToLobby: () => act("Could not return to the lobby", "mafia_back_to_lobby"),
      saveSettings: (settings: MafiaSettings) => act("Failed to update settings", "mafia_save_settings", { p_settings: settings }),
      claimHost: () => act("Could not become the host", "mafia_claim_host"),
      confirmRole: () => act("Failed to confirm the role", "mafia_confirm_role"),
      nightAction: (targetId: string) => act("Could not save your choice", "mafia_night_action", { p_target_id: targetId }),
      addTime: () => act("Could not add time", "mafia_add_time"),
      doneTalking: (done: boolean) => act("Could not skip the discussion", "mafia_done_talking", { p_done: done }),
      vote: (targetId: string) => {
        const match = snapshot.state?.match;
        return act("Could not save your vote", "mafia_vote", { p_target_id: targetId, p_round: match?.round, p_phase: match?.phase });
      },
    },
  };
}

export type MafiaStore = ReturnType<typeof createMafiaStore>;
export type MafiaActions = MafiaStore["actions"];
