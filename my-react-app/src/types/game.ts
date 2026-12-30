export interface GameState {
  isImpostor: boolean;
  secretWord: string | null;
}

export interface GameResults {
  winner: "impostor" | "players" | string;
  impostorUserId: string | null;
  impostorName: string | null;
  secretWord: string | null;
  impostorGuess: string | null;
  guessCorrect: boolean | null;
}

export interface ImpostorGuessState {
  isImpostor: boolean;
  hasGuessed: boolean;
  guess: string | null;
}

export type VotingPhase = "voting-1" | "voting-2" | "voting-3" | "voting-final";
export type SelectionPhase = "round2-selection" | "round3-selection";

/** A row of game_live_state: public to the whole table, so it never holds secrets. */
export interface LiveGameState {
  room_id: string;
  phase:
    | "role-reveal"
    | "discussion"
    | VotingPhase
    | SelectionPhase
    | "host-decision"
    | "impostor-guess"
    | "results";
  current_round: number;
  current_question_id: string | null;
  current_asker_user_id: string | null;
  current_target_user_id: string | null;
  turn_started_at: string | null;
  turn_duration_seconds: number;
}

export interface SelectionCandidate {
  user_id: string;
  display_name: string;
}

export interface SelectionStatus {
  has_selected: boolean;
  selected_count: number;
  total_players: number;
}

export interface VotingStatus {
  voted_count: number;
  total_players: number;
  has_voted: boolean;
}

export interface RoundQuestion {
  askerId: string;
  targetId: string;
}
