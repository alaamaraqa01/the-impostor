import type { LiveGameState, SelectionPhase, VotingPhase } from "../types/game";

type Phase = LiveGameState["phase"] | undefined;

export const isVotingPhase = (phase: Phase): phase is VotingPhase =>
  phase === "voting-1" || phase === "voting-2" || phase === "voting-3" || phase === "voting-final";

export const isSelectionPhase = (phase: Phase): phase is SelectionPhase =>
  phase === "round2-selection" || phase === "round3-selection";

/** Identifies one turn, so late answers for an earlier turn can be told apart. */
export const turnKey = (state: LiveGameState | null) =>
  state ? `${state.phase}:${state.current_asker_user_id}:${state.turn_started_at}` : "";
