import { isValidGuess } from "../lib/validation";
import { actorArgs, attempt, call, showError, cameTooLate } from "./api";
import { loadLiveState, loadPhaseData } from "./load";
import { isSelectionPhase, isVotingPhase } from "./phases";
import type { RoomStore } from "./store";

/** Everything a player can do during a match. The database checks each action again. */
export function createMatchActions(store: RoomStore) {
  const { get, set } = store;
  let startingNextGame = false;

  const seatArgs = () => ({ p_room_id: get().roomId, ...actorArgs(get()) });

  /** Reads the state after an action, in case the Realtime event is late. */
  const refresh = async () => {
    if (await loadLiveState(store)) await loadPhaseData(store);
  };

  /** The round being chosen for, when it is this seat's turn to choose. */
  const mySelectionRound = () => {
    const { liveState, actorUserId } = get();
    if (!liveState || !actorUserId || liveState.current_asker_user_id !== actorUserId) return null;
    if (!isSelectionPhase(liveState.phase)) return null;
    return liveState.phase === "round2-selection" ? 2 : 3;
  };

  const confirmRoleSeen = async () => {
    if (!get().gameState || !get().liveState) return false;
    return attempt(store, "loading", "Failed to confirm role", async () => {
      await call("confirm_my_role_seen", seatArgs());
      await refresh();
    });
  };

  const endDiscussion = async () => {
    if (get().liveState?.phase !== "discussion" || get().loading) return;
    await attempt(store, "loading", "Could not end the discussion", async () => {
      try {
        await call("advance_shared_discussion", { p_room_id: get().roomId });
      } catch (error) {
        // A second tap: the discussion is already over, which is what the host wanted.
        if (!cameTooLate(error)) throw error;
      }
      await refresh();
    });
  };

  const selectPlayer = async (targetId: string) => {
    const round = mySelectionRound();
    const { loading, isSavingSelection, isConfirmingSelection } = get();
    if (!round || loading || isSavingSelection || isConfirmingSelection) return;

    const previous = get().currentSelectionTargetId;
    set({ currentSelectionTargetId: targetId, selectionSaved: false });

    const saved = await attempt(store, "isSavingSelection", `Failed to save Round ${round} selection`, async () => {
      await call(`save_round${round}_selection`, { ...seatArgs(), p_target_user_id: targetId });
      await loadLiveState(store);
    });
    if (!saved && mySelectionRound() === round) {
      set({ currentSelectionTargetId: previous, selectionSaved: Boolean(previous) });
    }
  };

  const confirmSelection = async () => {
    const round = mySelectionRound();
    const { selectionSaved, isSavingSelection, isConfirmingSelection } = get();
    if (!round || !selectionSaved || isSavingSelection || isConfirmingSelection) return;

    await attempt(store, "isConfirmingSelection", `Failed to confirm Round ${round} selection`, async () => {
      await call(`confirm_round${round}_selection`, seatArgs());
      await refresh();
    });
  };

  const decideRound3 = async (startRound3: boolean) => {
    if (get().liveState?.phase !== "host-decision" || get().isDecidingRound3) return;
    await attempt(store, "isDecidingRound3", "Failed to submit Round 3 decision", async () => {
      await call("decide_round3", { p_room_id: get().roomId, p_start_round3: startRound3 });
      await refresh();
    });
  };

  /** Marks a suspect on this device only. submitVote sends it. */
  const selectVote = (suspectId: string) => {
    const { liveState, actorUserId, isSubmittingVote } = get();
    if (!isVotingPhase(liveState?.phase) || isSubmittingVote) return;
    if (!actorUserId || suspectId === actorUserId) return;
    set({ selectedVote: suspectId });
  };

  const submitVote = async () => {
    const { liveState, selectedVote, isSubmittingVote } = get();
    if (!isVotingPhase(liveState?.phase) || !selectedVote || isSubmittingVote) return false;

    return attempt(store, "isSubmittingVote", "Failed to submit your vote", async () => {
      await call("submit_vote", {
        ...seatArgs(),
        p_suspect_user_id: selectedVote,
        // A vote that arrives after its round closed must not count for the next one.
        p_expected_phase: liveState?.phase,
      });
      await refresh();
    });
  };

  const submitImpostorGuess = async (guess: string) => {
    const word = guess.trim();
    const { liveState, isSubmittingGuess, impostorWordOptions, revealedImpostorIds } = get();
    if (liveState?.phase !== "impostor-guess" || isSubmittingGuess) return false;
    if (!isValidGuess(word) || !impostorWordOptions.includes(word)) {
      set({ error: "Select a word from the available options." });
      return false;
    }
    return attempt(store, "isSubmittingGuess", "Failed to submit your guess", async () => {
      await call("submit_impostor_guess", {
        ...seatArgs(),
        // On a shared device the guess belongs to the Impostor's seat, not to the host's.
        ...(revealedImpostorIds.length > 0 && { p_actor_id: revealedImpostorIds[0] }),
        p_selected_word: word,
      });
      await refresh();
    });
  };

  const playAgain = async () => {
    if (get().isPlayingAgain) return;
    await attempt(store, "isPlayingAgain", "Failed to start another match", async () => {
      await call("play_again", { p_room_id: get().roomId });
      store.applyLiveState(null);
      set({ roomStatus: "waiting", gameState: null, gameResults: null });
    });
  };

  const startNextGame = async () => {
    if (startingNextGame) return;
    startingNextGame = true;
    set({ error: null });
    try {
      await call("start_next_game", { p_room_id: get().roomId });
      await refresh();
    } catch (error) {
      // Someone else may have started it first; then there is nothing to report.
      const latest = await loadLiveState(store);
      if (latest && latest.phase !== "results") await loadPhaseData(store);
      else showError(store, error, "Failed to start the next game");
    } finally {
      startingNextGame = false;
    }
  };

  /**
   * Reports an expired timer. Any player may do this: the server checks the clock, and two
   * devices reporting together is normal, so failures are not shown to the player.
   */
  const expirePhase = async () => {
    const phase = get().liveState?.phase;
    if (!phase) return;
    const name =
      phase === "discussion"
        ? "advance_shared_discussion"
        : isVotingPhase(phase)
          ? "finalize_voting_timeout"
          : isSelectionPhase(phase)
            ? "finalize_selection_timeout"
            : "expire_phase";
    try {
      await call(name, { p_room_id: get().roomId });
    } catch (error) {
      console.warn("Expired phase:", error);
    }
    await refresh();
  };

  return {
    confirmRoleSeen,
    endDiscussion,
    selectPlayer,
    confirmSelection,
    decideRound3,
    selectVote,
    submitVote,
    submitImpostorGuess,
    playAgain,
    startNextGame,
    expirePhase,
  };
}
