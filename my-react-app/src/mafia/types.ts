export type Role = "mafia" | "doctor" | "investigator" | "citizen";
export type Team = "mafia" | "citizens";

export type MafiaPhase =
  | "role-reveal"
  | "night-close" | "mafia-meet" | "mafia-pick" | "mafia-close"
  | "doctor-pick" | "doctor-close" | "investigator-pick" | "investigator-close" | "night-result"
  | "discussion" | "voting" | "vote-result" | "revote-talk" | "revoting"
  | "results";

/** Column names of mafia_settings, so the object goes to the database as it is. */
export interface MafiaSettings {
  mafia_count: number;
  doctor_count: number;
  investigator_count: number;
  citizen_count: number;
  discussion_seconds: number;
  voting_seconds: number;
  night_seconds: number;
  revote_seconds: number;
  reveal_role: boolean;
  doctor_self: boolean;
  doctor_repeat: boolean;
  tie_rule: "random" | "nobody";
}

/** What everybody is told after a night or a vote. */
export interface MafiaEvent {
  type: "first-night" | "night-kill" | "night-saved" | "tie" | "vote-kill" | "vote-nobody" | "vote-left";
  userId?: string;
  role?: Role | null;
  random?: boolean;
  automatic?: number;
  tally?: { userId: string; votes: number }[];
}

export interface MafiaPlayer {
  id: string;
  name: string;
  characterId: string;
  online: boolean;
  /** In the lobby: ready. During the role reveal: has seen their role. */
  ready: boolean;
  alive: boolean;
  /** Only filled in when this player may know it. */
  role?: Role | null;
  diedRound?: number | null;
  diedBy?: "vote" | "night" | "left" | null;
  voted?: boolean;
  /** A Mafia teammate's current target. */
  pick?: string | null;
  stats?: { votes: number; hits: number; successes: number } | null;
}

export interface MafiaMatch {
  number: number;
  phase: MafiaPhase;
  round: number;
  startedAt: string;
  endsAt: string | null;
  candidates: string[] | null;
  event: MafiaEvent | null;
  winner: Team | null;
  /** Who is done talking, and who has added time, in this discussion. Missing until the newer database script has run. */
  done?: string[];
  extended?: string[];
}

export interface MafiaMe {
  role: Role;
  alive: boolean;
  confirmed: boolean;
  vote: string | null;
  target: string | null;
  lastProtected: string | null;
  findings: { round: number; userId: string; isMafia: boolean }[];
}

/** The answer of mafia_get_state: everything this player may know, and nothing else. */
export interface MafiaState {
  now: string;
  hostId: string;
  hostOnline: boolean;
  settings: MafiaSettings;
  wins: Record<Team, number>;
  match: MafiaMatch | null;
  me: MafiaMe | null;
  players: MafiaPlayer[];
}
