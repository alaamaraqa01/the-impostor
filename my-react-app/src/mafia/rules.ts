import type { MafiaMatch, MafiaMe, MafiaPhase, MafiaPlayer, MafiaSettings, Role } from "./types";

// The database enforces all of this. Here it only decides what the screen offers.

export const ROLES: readonly Role[] = ["mafia", "doctor", "investigator", "citizen"];
export const MIN_MAFIA_PLAYERS = 4;
export const MAX_MAFIA_PLAYERS = 20;

type RoleCounts = Pick<MafiaSettings, "mafia_count" | "doctor_count" | "investigator_count" | "citizen_count">;

export const totalRoles = (counts: RoleCounts) =>
  counts.mafia_count + counts.doctor_count + counts.investigator_count + counts.citizen_count;

/** In the game or not: a table has at most one of each. */
type SpecialCounts = Pick<RoleCounts, "doctor_count" | "investigator_count">;

/** A balanced table that keeps the host's special roles. Seven players: 2 Mafia, 1 Doctor, 1 Investigator, 3 Citizens. */
export function balancedRoles(players: number, special: SpecialCounts = { doctor_count: 1, investigator_count: 1 }): RoleCounts {
  const mafia_count = Math.max(1, Math.round(players / 4 + 0.01));
  const doctor_count = Math.min(1, special.doctor_count);
  const investigator_count = Math.min(1, special.investigator_count);
  return {
    mafia_count,
    doctor_count,
    investigator_count,
    citizen_count: players - mafia_count - doctor_count - investigator_count,
  };
}

/** Puts a special role in the game or takes it out. A citizen makes room, so the table keeps its size. */
export function toggleRole(counts: RoleCounts, key: keyof SpecialCounts): RoleCounts {
  const next = counts[key] > 0 ? 0 : 1;
  return { ...counts, [key]: next, citizen_count: Math.max(0, counts.citizen_count + counts[key] - next) };
}

export const DEFAULT_SETTINGS: MafiaSettings = {
  ...balancedRoles(7),
  discussion_seconds: 180,
  voting_seconds: 45,
  night_seconds: 25,
  revote_seconds: 30,
  reveal_role: true,
  doctor_self: true,
  doctor_repeat: false,
  tie_rule: "random",
};

export type SettingsProblem = "tooFewPlayers" | "tooManyPlayers" | "tooManyMafia" | "moreSeatsThanRoles";

export function settingsProblem(settings: RoleCounts, seated = 0): SettingsProblem | null {
  const total = totalRoles(settings);
  if (total < MIN_MAFIA_PLAYERS) return "tooFewPlayers";
  if (total > MAX_MAFIA_PLAYERS) return "tooManyPlayers";
  if (settings.mafia_count >= total - settings.mafia_count) return "tooManyMafia";
  if (total < seated) return "moreSeatsThanRoles";
  return null;
}

const NIGHT: ReadonlySet<MafiaPhase> = new Set<MafiaPhase>([
  "night-close", "mafia-meet", "mafia-pick", "mafia-close",
  "doctor-pick", "doctor-close", "investigator-pick", "investigator-close",
]);

export const isNight = (phase: MafiaPhase) => NIGHT.has(phase);
export const isTalk = (phase: MafiaPhase) => phase === "discussion" || phase === "revote-talk";
export const isVote = (phase: MafiaPhase) => phase === "voting" || phase === "revoting";

const AWAKE: Partial<Record<MafiaPhase, Role>> = {
  "mafia-meet": "mafia",
  "mafia-pick": "mafia",
  "doctor-pick": "doctor",
  "investigator-pick": "investigator",
};

/** Whose eyes are open. Everybody else, and everybody who is out, sees only the night. */
export const isAwake = (match: MafiaMatch, me: MafiaMe) => me.alive && AWAKE[match.phase] === me.role;

/** Why a player cannot be chosen right now, or null if they can. */
export type Blocked = "dead" | "self" | "team" | "lastNight" | "notTied";

export function blockedReason(
  match: MafiaMatch,
  me: MafiaMe,
  settings: MafiaSettings,
  myId: string,
  player: MafiaPlayer
): Blocked | null {
  if (!player.alive) return "dead";
  const isMe = player.id === myId;
  if (isVote(match.phase)) {
    if (isMe) return "self";
    return match.phase === "revoting" && !match.candidates?.includes(player.id) ? "notTied" : null;
  }
  if (match.phase === "mafia-pick") return isMe || player.role === "mafia" ? "team" : null;
  if (match.phase === "doctor-pick") {
    if (isMe && !settings.doctor_self) return "self";
    return !settings.doctor_repeat && me.lastProtected === player.id ? "lastNight" : null;
  }
  return isMe ? "self" : null;
}

/** The Mafia's choice counts only when every living member wants the same player. */
export function agreedTarget(players: readonly MafiaPlayer[]): string | null {
  const picks = players.filter((player) => player.role === "mafia" && player.alive).map((player) => player.pick);
  return picks.length > 0 && picks[0] && picks.every((pick) => pick === picks[0]) ? picks[0] : null;
}

/** Who may talk, and whom this device plays. Nobody talks at night; the living never hear those who are out. */
export function voiceRule(match: MafiaMatch | null, me: MafiaMe | null, players: readonly MafiaPlayer[]) {
  const everyone = players.map((player) => player.id);
  if (!match || !me || match.phase === "results") return { canSpeak: true, audibleIds: everyone };
  if (isNight(match.phase)) return { canSpeak: false, audibleIds: [] };
  return { canSpeak: me.alive, audibleIds: players.filter((player) => player.alive).map((player) => player.id) };
}

/** Milliseconds until the next question to the server: at the deadline, or sooner to stay in step. */
export function nextPollMs(match: MafiaMatch | null, serverNow: number) {
  const regular = match && match.phase !== "results" ? 2_500 : 5_000;
  if (!match?.endsAt) return regular;
  const left = Date.parse(match.endsAt) - serverNow;
  return Math.max(400, Math.min(regular, left + 120));
}
