import { supabase } from "../lib/supabase";
import type {
  LiveGameState,
  SelectionCandidate,
  SelectionStatus,
  VotingStatus,
} from "../types/game";
import type { SessionRanking, SessionSettings } from "../types/session";
import { cameTooLate, actorArgs, call, showError } from "./api";
import { isSelectionPhase, isVotingPhase, turnKey } from "./phases";
import type { RoomStore } from "./store";

// Each loader reads one thing and drops the answer if it arrives too late to be true.

const roomArgs = (store: RoomStore) => ({ p_room_id: store.get().roomId });
const seatArgs = (store: RoomStore) => ({ ...roomArgs(store), ...actorArgs(store.get()) });

export async function loadLiveState(store: RoomStore): Promise<LiveGameState | null> {
  const isCurrent = store.begin("live");
  const { data, error } = await supabase
    .from("game_live_state")
    .select("*")
    .eq("room_id", store.get().roomId)
    .maybeSingle();

  if (!isCurrent()) return null;
  if (error) {
    showError(store, error, "Could not load live game state");
    return null;
  }
  store.applyLiveState(data as LiveGameState | null);
  return data as LiveGameState | null;
}

async function loadGameState(store: RoomStore) {
  const isCurrent = store.begin("game", true);
  try {
    const rows = await call<
      | { is_impostor: boolean; secret_word: string | null; game_status: "active" | "finished" }[]
      | null
    >("get_my_game_state", seatArgs(store));
    if (!isCurrent()) return;

    const row = rows?.[0];
    if (!row) throw new Error("Game state not found");
    const finished = row.game_status === "finished" || store.get().liveState?.phase === "results";

    store.set({
      gameState: {
        isImpostor: row.is_impostor,
        secretWord: row.is_impostor && !finished ? null : row.secret_word,
      },
    });
  } catch (error) {
    if (isCurrent()) showError(store, error, "Failed to load game state");
  }
}

/** Only counts and this player's own choice. Other people's votes are never sent. */
export async function loadVoting(store: RoomStore) {
  const isCurrent = store.begin("voting", true);
  const phase = store.get().liveState?.phase;
  const isStale = () => !isCurrent() || store.get().liveState?.phase !== phase;

  try {
    const [rows, myVote] = await Promise.all([
      call<VotingStatus[] | null>("get_voting_status", seatArgs(store)),
      call<string | null>("get_my_voting_choice", seatArgs(store)),
    ]);
    if (isStale()) return;

    const status = rows?.[0];
    if (!status) throw new Error("Voting status not found");

    store.set({
      votingStatus: {
        voted_count: Number(status.voted_count),
        total_players: Number(status.total_players),
        has_voted: status.has_voted,
      },
      myVote,
      // Keep a choice that is not submitted yet: polling must not wipe it.
      selectedVote: store.get().selectedVote ?? myVote,
    });
  } catch (error) {
    if (!isStale() && !cameTooLate(error)) showError(store, error, "Failed to load voting status");
  }
}

/** Who asks whom this round. The choices were made in the open, so everyone may see them. */
async function loadRoundQuestions(store: RoomStore) {
  const { roomId } = store.get();
  try {
    const rows = await call<{ asker_user_id: string; target_user_id: string }[] | null>(
      "get_round_questions",
      roomArgs(store)
    );
    if (store.get().roomId !== roomId || store.get().liveState?.phase !== "discussion") return;
    store.set({
      roundQuestions: (rows ?? []).map((row) => ({
        askerId: row.asker_user_id,
        targetId: row.target_user_id,
      })),
    });
  } catch (error) {
    console.error("Could not load the round's questions:", error);
  }
}

async function loadWordOptions(store: RoomStore, args = seatArgs(store)) {
  const isCurrent = store.begin("words", true);
  try {
    const rows = await call<{ option_word: string | null }[] | null>(
      "get_impostor_word_options",
      args
    );
    if (!isCurrent()) return;
    const words = (rows ?? []).map((row) => row.option_word?.trim() ?? "").filter(Boolean);
    store.set({ impostorWordOptions: [...new Set(words)] });
  } catch (error) {
    if (!cameTooLate(error)) console.error("Could not load the word options:", error);
  }
}

/**
 * The guess on one shared device: the whole table sees who the Impostor is, and that seat picks a word.
 * The device plays every seat, so it asks for each of them.
 */
async function loadSharedGuess(store: RoomStore) {
  const isCurrent = store.begin("guess", true);
  const { players } = store.get();
  const argsFor = (id: string) => ({ ...roomArgs(store), p_actor_id: id });
  try {
    const seats = await Promise.all(
      players.map(async ({ id }) => {
        const rows = await call<{ is_impostor: boolean }[] | null>("get_impostor_guess_state", argsFor(id));
        return { id, isImpostor: rows?.[0]?.is_impostor === true };
      })
    );
    if (!isCurrent() || store.get().liveState?.phase !== "impostor-guess") return;

    const impostorIds = seats.filter((seat) => seat.isImpostor).map((seat) => seat.id);
    store.set({ revealedImpostorIds: impostorIds });
    if (impostorIds.length > 0 && store.get().impostorWordOptions.length === 0) {
      await loadWordOptions(store, argsFor(impostorIds[0]));
    }
  } catch (error) {
    if (isCurrent() && !cameTooLate(error)) showError(store, error, "Could not load the guess");
  }
}

async function loadGuess(store: RoomStore) {
  if (store.get().sessionSettings.gameMode === "pass_play") return loadSharedGuess(store);
  const isCurrent = store.begin("guess", true);
  try {
    const rows = await call<
      { is_impostor: boolean; has_guessed: boolean; guess: string | null }[] | null
    >("get_impostor_guess_state", seatArgs(store));
    if (!isCurrent()) return;

    const row = rows?.[0];
    store.set({
      guessState: row
        ? {
            isImpostor: row.is_impostor,
            hasGuessed: row.has_guessed,
            guess: row.is_impostor ? row.guess : null,
          }
        : null,
    });
    if (row?.is_impostor && !row.has_guessed && store.get().impostorWordOptions.length === 0) {
      await loadWordOptions(store);
    }
  } catch (error) {
    console.error("Could not load the guess:", error);
  }
}

async function loadResults(store: RoomStore) {
  const { roomId } = store.get();
  try {
    const [results, rankings] = await Promise.all([
      call<
        | {
            winner: string;
            impostor_user_id: string | null;
            impostor_name: string | null;
            secret_word: string | null;
            impostor_guess: string | null;
            guess_correct: boolean | null;
          }[]
        | null
      >("get_game_results", roomArgs(store)),
      call<
        | {
            user_id: string;
            display_name: string;
            total_points: number;
            rank: number;
            games: SessionRanking["games"] | null;
          }[]
        | null
      >("get_session_results", roomArgs(store)),
    ]);
    if (store.get().roomId !== roomId || store.get().liveState?.phase !== "results") return;

    const result = results?.[0];
    store.set({
      gameResults: result
        ? {
            winner: result.winner,
            impostorUserId: result.impostor_user_id,
            impostorName: result.impostor_name,
            secretWord: result.secret_word,
            impostorGuess: result.impostor_guess,
            guessCorrect: result.guess_correct,
          }
        : null,
      sessionRankings: (rankings ?? []).map((row) => ({
        userId: row.user_id,
        displayName: row.display_name,
        totalPoints: row.total_points,
        rank: row.rank,
        games: row.games ?? [],
      })),
    });
  } catch (error) {
    console.error("Could not load the results:", error);
  }
}

async function loadSelection(store: RoomStore) {
  const state = store.get().liveState;
  if (!state || !isSelectionPhase(state.phase)) return;

  const isCurrent = store.begin("selection");
  const isRound2 = state.phase === "round2-selection";

  try {
    const [candidates, status, ownSelection] = await Promise.all([
      call<SelectionCandidate[] | null>(
        isRound2 ? "get_round2_candidates" : "get_round3_candidates",
        seatArgs(store)
      ),
      isRound2 ? call<SelectionStatus[] | null>("get_round2_status", roomArgs(store)) : null,
      isRound2
        ? call<{ target_user_id: string | null }[] | null>(
            "get_round2_current_selection",
            seatArgs(store)
          )
        : null,
    ]);
    const latest = store.get().liveState;
    if (!latest || !isCurrent() || turnKey(latest) !== turnKey(state)) return;

    const isAsker = latest.current_asker_user_id === store.get().actorUserId;
    const target =
      (isAsker && ownSelection?.[0]?.target_user_id) || latest.current_target_user_id;
    store.set({
      candidates: candidates ?? [],
      selectionStatus: status?.[0] ?? null,
      currentSelectionTargetId: target,
      selectionSaved: isAsker && Boolean(target),
    });
  } catch (error) {
    if (isCurrent() && !cameTooLate(error)) showError(store, error, "Could not load candidates");
  }
}

/** Loads whatever the current phase needs besides the live state itself. */
export async function loadPhaseData(store: RoomStore) {
  const { liveState, gameState } = store.get();
  if (!liveState) return;
  const { phase } = liveState;
  const jobs: Promise<void>[] = [];

  if (!gameState || phase === "role-reveal" || phase === "results") jobs.push(loadGameState(store));
  if (isSelectionPhase(phase)) jobs.push(loadSelection(store));
  if (isVotingPhase(phase)) jobs.push(loadVoting(store));
  if (phase === "discussion") jobs.push(loadRoundQuestions(store));
  if (phase === "impostor-guess") jobs.push(loadGuess(store));
  if (phase === "results") jobs.push(loadResults(store));

  await Promise.all(jobs);
}

/** Reads the room, its players and the running match again from the database. */
export async function loadRoom(store: RoomStore) {
  const { roomId, currentUserId } = store.get();
  if (!roomId) return;
  const isCurrent = store.begin("room");

  const [{ data: room, error: roomError }, { data: rows, error: playersError }] = await Promise.all([
    supabase
      .from("rooms")
      .select(
        "host_id, status, game_mode, max_players, impostor_count, games_count, current_game_number, session_complete, discussion_seconds, voting_seconds"
      )
      .eq("id", roomId)
      .maybeSingle(),
    supabase
      .from("players")
      .select("id, user_id, display_name, is_ready, character_id")
      .eq("room_id", roomId)
      .order("joined_at", { ascending: true }),
  ]);
  if (!isCurrent()) return;
  // Usually a network problem. Keep the seat, so the next resync can recover.
  if (roomError) return showError(store, roomError, "Could not load the room");
  if (!room) return store.closeRoom("This room is closed, or you are no longer at the table.");
  if (playersError) return showError(store, playersError, "Could not load players");

  if (room.host_id !== currentUserId && !rows.some((row) => row.user_id === currentUserId)) {
    return store.closeRoom("You are no longer at this table.");
  }

  const isPlaying = room.status !== "waiting";
  store.set({
    roomStatus: isPlaying ? "playing" : "waiting",
    players: rows.map((row) => ({
      id: row.user_id,
      rowId: row.id,
      name: row.display_name,
      isHost: row.user_id === room.host_id,
      isReady: row.is_ready,
      characterId: row.character_id ?? "mask",
    })),
    sessionSettings: {
      gameMode: room.game_mode as SessionSettings["gameMode"],
      maxPlayers: room.max_players,
      impostorCount: room.impostor_count,
      gamesCount: room.games_count,
      discussionSeconds: room.discussion_seconds,
      votingSeconds: room.voting_seconds,
      currentGameNumber: room.current_game_number,
      sessionComplete: room.session_complete,
    },
  });

  // Mafia has its own match, with its own rules about who may see what: src/mafia/store.ts.
  if (!isPlaying || room.game_mode === "mafia") {
    store.cancel("live", "game");
    store.applyLiveState(null);
    store.set({ gameState: null, gameResults: null });
    return;
  }
  if (await loadLiveState(store)) await loadPhaseData(store);
}
