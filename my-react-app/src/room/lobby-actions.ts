import { authenticatePlayer, withPlayer } from "../lib/auth";
import { friendlyError } from "../lib/errors";
import { supabase } from "../lib/supabase";
import { isValidPlayerName, isValidRoomCode, normalizeName } from "../lib/validation";
import type { MafiaSettings } from "../mafia/types";
import type { CreateSessionPayload, SessionSettings } from "../types/session";
import { attempt, call } from "./api";
import { loadLiveState, loadPhaseData } from "./load";
import { clearStoredRoom, readSession, readSettings, storeSession, storeSettings } from "./storage";
import type { RoomStore } from "./store";

const LOOK_SETTLE_MS = 2_000;
const NAME_RULE = "Enter a name with 2 to 20 characters.";

const saveTimers = (roomId: string, settings: Pick<SessionSettings, "discussionSeconds" | "votingSeconds">) =>
  call("update_room_timers", {
    p_room_id: roomId,
    p_discussion_seconds: settings.discussionSeconds,
    p_voting_seconds: settings.votingSeconds,
  });

/** Saves the timers and seats the Pass & Play names. Returns what went wrong, if anything. */
async function finishSetup(roomId: string, payload: CreateSessionPayload): Promise<string | null> {
  let warning: string | null = null;
  try {
    await saveTimers(roomId, payload);
  } catch (error) {
    warning = friendlyError(error, "Could not save the timers");
  }
  if (payload.gameMode !== "pass_play") return warning;

  const host = payload.playerName.trim().toLowerCase();
  for (const name of (payload.playerNames ?? []).map((entry) => entry.trim())) {
    if (!name || name.toLowerCase() === host) continue;
    try {
      await call("add_pass_play_player", { p_room_id: roomId, p_display_name: name });
    } catch (error) {
      return friendlyError(error, `Could not add ${name}`);
    }
  }
  return warning;
}

/** Entering, setting up and leaving a room. */
export function createLobbyActions(store: RoomStore) {
  const { get, set } = store;

  /** A lobby action on the current room. */
  const act = (
    fallback: string,
    name: string,
    args: Record<string, unknown> = {},
    { busy = true } = {}
  ) => attempt(store, busy ? "loading" : null, fallback, () => call(name, { p_room_id: get().roomId, ...args }));

  const createRoom = async (payload: CreateSessionPayload) => {
    let roomCode: string | null = null;

    await attempt(store, "loading", "Failed to create room", async () => {
      if (!isValidPlayerName(payload.playerName)) throw new Error(NAME_RULE);

      const { user, data } = await withPlayer(() =>
        supabase.rpc("create_configured_room", {
          p_display_name: normalizeName(payload.playerName),
          p_game_mode: payload.gameMode,
          p_max_players: payload.maxPlayers,
          p_impostor_count: payload.impostorCount,
          p_games_count: payload.gamesCount,
        })
      );
      const created = (data as { room_id: string; room_code: string }[] | null)?.[0];
      if (!created) throw new Error("Could not create the room");

      const warning = await finishSetup(created.room_id, payload);
      const sessionSettings: SessionSettings = {
        gameMode: payload.gameMode,
        maxPlayers: payload.maxPlayers,
        impostorCount: payload.impostorCount,
        gamesCount: payload.gamesCount,
        discussionSeconds: payload.discussionSeconds,
        votingSeconds: payload.votingSeconds,
        currentGameNumber: 0,
        sessionComplete: false,
      };
      roomCode = created.room_code;
      storeSession({ roomId: created.room_id, roomCode });
      storeSettings(sessionSettings);
      // Last, so the lobby never opens before the setup above has finished.
      store.openRoom({
        roomId: created.room_id,
        roomCode,
        currentUserId: user.id,
        sessionSettings,
        error: warning,
      });
    });

    return roomCode as string | null;
  };

  const createMafiaRoom = (playerName: string, settings: MafiaSettings) =>
    attempt(store, "loading", "Failed to create room", async () => {
      if (!isValidPlayerName(playerName)) throw new Error(NAME_RULE);

      const { user, data } = await withPlayer(() =>
        supabase.rpc("mafia_create_room", { p_display_name: normalizeName(playerName), p_settings: settings })
      );
      const created = (data as { room_id: string; room_code: string }[] | null)?.[0];
      if (!created) throw new Error("Could not create the room");

      const sessionSettings: SessionSettings = { ...readSettings(), gameMode: "mafia" };
      storeSession({ roomId: created.room_id, roomCode: created.room_code });
      storeSettings(sessionSettings);
      store.openRoom({ roomId: created.room_id, roomCode: created.room_code, currentUserId: user.id, sessionSettings });
    });

  const joinRoom = (code: string, playerName: string) =>
    attempt(store, "loading", "Failed to join room", async () => {
      if (!isValidPlayerName(playerName)) throw new Error(NAME_RULE);
      if (!isValidRoomCode(code)) throw new Error("Enter a valid 6-character room code.");

      const roomCode = code.trim().toUpperCase();
      const { user, data: roomId } = await withPlayer(() =>
        supabase.rpc("join_room", { p_code: roomCode, p_display_name: normalizeName(playerName) })
      );
      if (!roomId) throw new Error("Could not join room");

      storeSession({ roomId, roomCode });
      store.openRoom({ roomId, roomCode, currentUserId: user.id });
    });

  /** After a refresh: returns to the seat this browser tab had. */
  const restoreRoom = async () => {
    const session = readSession();
    if (!session || get().roomId) return;
    try {
      const user = await authenticatePlayer();
      if (!get().roomId) store.openRoom({ ...session, currentUserId: user.id });
    } catch (error) {
      console.error("Could not return to the room:", error);
      clearStoredRoom();
    }
  };

  const toggleReady = async () => {
    const { roomStatus, loading, players, currentUserId } = get();
    if (roomStatus !== "waiting" || loading) return;

    const me = players.find((player) => player.id === currentUserId);
    if (!me) return set({ error: "Your player record was not found." });

    const isReady = !me.isReady;
    if (await act("Failed to update ready status", "set_ready", { p_ready: isReady })) {
      set({
        players: get().players.map((player) => (player.id === me.id ? { ...player, isReady } : player)),
      });
    }
  };

  const startGame = () =>
    attempt(store, "loading", "Failed to start game", async () => {
      await call("start_game", { p_room_id: get().roomId });
      set({ roomStatus: "playing" });
      if (await loadLiveState(store)) await loadPhaseData(store);
    });

  const updateSettings = (next: SessionSettings) =>
    attempt(store, "loading", "Failed to update settings", async () => {
      const roomId = get().roomId as string;
      await call("update_room_settings", {
        p_room_id: roomId,
        p_max_players: next.maxPlayers,
        p_impostor_count: next.impostorCount,
        p_games_count: next.gamesCount,
      });
      await saveTimers(roomId, next);
      set({ sessionSettings: next });
    });

  // One request per seat at a time. Quick taps skip the looks in between and send only the last one.
  const wantedLooks = new Map<string, string>();

  const setCharacter = async (characterId: string, playerId?: string) => {
    const { roomId, currentUserId, players, sessionSettings } = get();
    const seatId = playerId ?? currentUserId;
    const seat = players.find((player) => player.id === seatId);
    if (!seat || seat.characterId === characterId) return true;

    const isSending = wantedLooks.has(seat.id);
    wantedLooks.set(seat.id, characterId);
    store.chooseLook(seat.id, characterId);
    if (isSending) return true;

    let saved = seat.characterId;
    let ok = true;
    while (ok && get().roomId === roomId && wantedLooks.get(seat.id) !== saved) {
      const next = wantedLooks.get(seat.id) as string;
      ok = await act(
        "Failed to update character",
        "set_player_character",
        { p_character_id: next, ...(sessionSettings.gameMode === "pass_play" && { p_actor_id: seat.id }) },
        { busy: false }
      );
      if (ok) saved = next;
    }
    wantedLooks.delete(seat.id);
    if (get().roomId !== roomId) return ok;
    if (!ok) store.releaseLook(seat.id, saved);
    // Answers that were already on their way may still hold an older look.
    else window.setTimeout(() => !wantedLooks.has(seat.id) && store.releaseLook(seat.id), LOOK_SETTLE_MS);
    return ok;
  };

  const addPassPlayPlayer = async (name: string) => {
    if (!isValidPlayerName(name)) return set({ error: NAME_RULE });
    await act("Failed to add player", "add_pass_play_player", { p_display_name: name.trim() });
  };

  const renamePassPlayPlayer = (playerId: string, name: string) =>
    act(
      "Failed to rename player",
      "rename_pass_play_player",
      { p_player_id: playerId, p_display_name: name.trim() },
      { busy: false }
    );

  const reorderPassPlayPlayers = (playerIds: string[]) =>
    act("Failed to reorder players", "reorder_pass_play_players", { p_player_ids: playerIds }, { busy: false });

  const removePassPlayPlayer = (playerId: string) =>
    act("Failed to remove player", "remove_pass_play_player", { p_player_id: playerId }, { busy: false });

  const removePlayer = (playerId: string) =>
    act("Failed to remove player", "remove_player", { p_player_id: playerId }, { busy: false });

  /** When the host leaves, the room closes for everybody, in every mode. */
  const leaveRoom = async () => {
    const { sessionSettings, players, currentUserId } = get();
    const isHost = players.some((player) => player.id === currentUserId && player.isHost);
    const leave = sessionSettings.gameMode !== "mafia" ? "leave_room" : isHost ? "cancel_room" : "mafia_leave";
    if (await act("Failed to leave room", leave)) store.closeRoom();
  };

  const cancelRoom = async () => {
    if (await act("Failed to cancel the room", "cancel_room")) store.closeRoom();
  };

  return {
    createRoom,
    createMafiaRoom,
    joinRoom,
    restoreRoom,
    toggleReady,
    startGame,
    updateSettings,
    setCharacter,
    addPassPlayPlayer,
    renamePassPlayPlayer,
    reorderPassPlayPlayers,
    removePassPlayPlayer,
    removePlayer,
    leaveRoom,
    cancelRoom,
  };
}
