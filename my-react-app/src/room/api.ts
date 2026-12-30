import { friendlyError } from "../lib/errors";
import { supabase } from "../lib/supabase";
import type { RoomState, RoomStore } from "./store";

/** Runs a database function and returns its result, or throws its error. */
export async function call<T = null>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

/** In Pass & Play one signed-in device plays every seat, so it must say which one is acting. */
export const actorArgs = ({ sessionSettings, actorUserId }: RoomState) =>
  sessionSettings.gameMode === "pass_play" && actorUserId ? { p_actor_id: actorUserId } : {};

type BusyFlag =
  | "loading"
  | "isSavingSelection"
  | "isConfirmingSelection"
  | "isDecidingRound3"
  | "isSubmittingVote"
  | "isSubmittingGuess"
  | "isPlayingAgain";

export function showError(store: RoomStore, error: unknown, fallback: string) {
  store.set({ error: friendlyError(error, fallback) });
  console.error(`${fallback}:`, error);
}

/** The match moved on before this request arrived. The new phase is already on its way, so nothing is wrong. */
export const cameTooLate = (error: unknown) =>
  error instanceof Object && "message" in error && /is not active$/i.test(String(error.message));

/** Runs a player's action: marks it as busy, and shows the reason if it fails. */
export async function attempt(
  store: RoomStore,
  flag: BusyFlag | null,
  fallback: string,
  action: () => Promise<unknown>
): Promise<boolean> {
  store.set({ error: null, ...(flag && { [flag]: true }) });
  try {
    await action();
    return true;
  } catch (error) {
    showError(store, error, fallback);
    return false;
  } finally {
    if (flag) store.set({ [flag]: false });
  }
}
