export function maxImpostorsFor(playerCount: number) {
  return Math.max(1, playerCount - 2);
}

/** The table has 20 chairs and there are 20 characters. The database enforces the same limit. */
export const MAX_PLAYERS = 20;

/** Below this, a question and its answer hardly fit in a turn. */
export const MIN_TURN_SECONDS = 15;

export function isValidCapacity(maxPlayers: number) {
  return Number.isInteger(maxPlayers) && maxPlayers >= 3 && maxPlayers <= MAX_PLAYERS;
}

export function isValidImpostorCount(impostorCount: number, playerCount: number) {
  return (
    Number.isInteger(impostorCount) &&
    impostorCount >= 1 &&
    impostorCount <= maxImpostorsFor(playerCount)
  );
}

export function isValidGamesCount(gamesCount: number) {
  return Number.isInteger(gamesCount) && gamesCount >= 1 && gamesCount <= 10;
}

export function isValidDiscussionSeconds(seconds: number) {
  return Number.isInteger(seconds) && seconds >= 30 && seconds <= 600;
}

export function isValidVotingSeconds(seconds: number) {
  return Number.isInteger(seconds) && seconds >= 15 && seconds <= 180;
}

export function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

export function isValidPlayerName(name: string) {
  const normalized = normalizeName(name);
  return normalized.length >= 2 && normalized.length <= 20;
}

export function isValidRoomCode(code: string) {
  return /^[A-Z0-9]{6}$/.test(code.trim().toUpperCase());
}

export function isValidGuess(guess: string) {
  const trimmed = guess.trim();
  return trimmed.length >= 2 && trimmed.length <= 40;
}

export function playerNameError(name: string) {
  const normalized = normalizeName(name);
  if (!normalized) return "Enter your name to continue.";
  if (normalized.length < 2) return "Name must be at least 2 characters.";
  if (normalized.length > 20) return "Name must be 20 characters or fewer.";
  return null;
}

export function roomCodeError(code: string) {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return "Enter the 6-character room code.";
  if (normalized.length !== 6) return "Room codes are 6 characters.";
  if (!isValidRoomCode(normalized)) return "Use only letters and numbers from the room code.";
  return null;
}

export function hasDuplicateNames(names: string[]) {
  const seen = new Set<string>();
  for (const name of names) {
    const key = normalizeName(name).toLowerCase();
    if (!key) continue;
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

export const REACTION_EMOJIS = ["😂", "👀", "🤨", "😱", "👍", "🤔"] as const;

export function isAllowedReaction(emoji: string) {
  return (REACTION_EMOJIS as readonly string[]).includes(emoji);
}
