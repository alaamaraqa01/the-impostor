export type GameMode = "online" | "local" | "pass_play" | "mafia";

export interface SessionSettings {
  gameMode: GameMode;
  maxPlayers: number;
  impostorCount: number;
  gamesCount: number;
  discussionSeconds: number;
  votingSeconds: number;
  currentGameNumber: number;
  sessionComplete: boolean;
}

export interface CreateSessionPayload {
  playerName: string;
  gameMode: GameMode;
  maxPlayers: number;
  impostorCount: number;
  gamesCount: number;
  discussionSeconds: number;
  votingSeconds: number;
  playerNames?: string[];
}

export interface SessionRanking {
  userId: string;
  displayName: string;
  totalPoints: number;
  rank: number;
  games: Array<{
    game: number;
    points: number;
    breakdown: Record<string, number | boolean>;
  }>;
}

export type HairStyle =
  | "short" | "spiky" | "curly" | "afro" | "bald"
  | "long" | "bob" | "bun" | "ponytail"
  | "cap" | "beanie" | "hijab" | "keffiyeh";

export interface CharacterLook {
  id: string;
  label: string;
  skin: string;
  hairStyle: HairStyle;
  hair: string;
  shirt: string;
  trousers: string;
  shoes: string;
  beard?: boolean;
  glasses?: boolean;
}

// The ids are stored in the database. A new one must also be added to set_player_character in
// supabase/sql/03-rooms.sql; a test compares the two lists.
export const CHARACTERS: readonly CharacterLook[] = [
  { id: "mask", label: "Adam", skin: "#e8b48c", hairStyle: "short", hair: "#3b2417", shirt: "#3b82f6", trousers: "#334155", shoes: "#f1f5f9" },
  { id: "crown", label: "Lina", skin: "#f2c7a5", hairStyle: "long", hair: "#7c3f1d", shirt: "#f59e0b", trousers: "#475569", shoes: "#7c2d12" },
  { id: "dagger", label: "Omar", skin: "#c98d62", hairStyle: "short", hair: "#1c1410", shirt: "#0f766e", trousers: "#292524", shoes: "#d6d3d1", beard: true },
  { id: "lantern", label: "Sara", skin: "#eab991", hairStyle: "hijab", hair: "#c084fc", shirt: "#7c3aed", trousers: "#312e81", shoes: "#e9d5ff" },
  { id: "raven", label: "Zed", skin: "#8d5a3b", hairStyle: "curly", hair: "#15100d", shirt: "#e2e8f0", trousers: "#1e3a8a", shoes: "#fb923c", glasses: true },
  { id: "key", label: "Sam", skin: "#f0c09b", hairStyle: "cap", hair: "#0ea5e9", shirt: "#64748b", trousers: "#3f3f46", shoes: "#0ea5e9" },
  { id: "coin", label: "Victor", skin: "#dba27a", hairStyle: "bald", hair: "#6b4a34", shirt: "#a16207", trousers: "#374151", shoes: "#111827", beard: true, glasses: true },
  { id: "rose", label: "Maya", skin: "#a86f48", hairStyle: "ponytail", hair: "#2a1712", shirt: "#ec4899", trousers: "#4c1d95", shoes: "#fce7f3" },
  { id: "pearl", label: "Nora", skin: "#f3cdae", hairStyle: "bob", hair: "#1b1512", shirt: "#14b8a6", trousers: "#1f2937", shoes: "#fef3c7" },
  { id: "compass", label: "Yousef", skin: "#d9a273", hairStyle: "spiky", hair: "#2b1a10", shirt: "#dc2626", trousers: "#1e293b", shoes: "#f8fafc" },
  { id: "feather", label: "Hana", skin: "#efc19c", hairStyle: "hijab", hair: "#fbcfe8", shirt: "#1d4ed8", trousers: "#172554", shoes: "#fbcfe8", glasses: true },
  { id: "anchor", label: "Karim", skin: "#7a4a2e", hairStyle: "afro", hair: "#17100c", shirt: "#facc15", trousers: "#365314", shoes: "#f5f5f4" },
  { id: "candle", label: "Rita", skin: "#f6d2b8", hairStyle: "bun", hair: "#b4441c", shirt: "#16a34a", trousers: "#44403c", shoes: "#a16207" },
  { id: "shield", label: "Khalil", skin: "#cf9767", hairStyle: "keffiyeh", hair: "#f1f5f9", shirt: "#d6c3a1", trousers: "#57534e", shoes: "#451a03", beard: true },
  { id: "clover", label: "Finn", skin: "#f7d6bf", hairStyle: "short", hair: "#d9682b", shirt: "#4d7c0f", trousers: "#1e3a5f", shoes: "#fafaf9", beard: true },
  { id: "star", label: "Mei", skin: "#f4d0a9", hairStyle: "long", hair: "#111014", shirt: "#fb7185", trousers: "#3b0764", shoes: "#f43f5e" },
  { id: "moon", label: "Dana", skin: "#b67a50", hairStyle: "curly", hair: "#7a2e12", shirt: "#a5b4fc", trousers: "#334155", shoes: "#c7d2fe" },
  { id: "wolf", label: "Leo", skin: "#e3ab82", hairStyle: "beanie", hair: "#ea580c", shirt: "#1f2937", trousers: "#64748b", shoes: "#ea580c", beard: true },
  { id: "violet", label: "Grace", skin: "#ecc3a4", hairStyle: "bun", hair: "#cbd5e1", shirt: "#c084fc", trousers: "#4a044e", shoes: "#e5e7eb", glasses: true },
  { id: "ember", label: "Tariq", skin: "#c48a5c", hairStyle: "spiky", hair: "#9ca3af", shirt: "#7f1d1d", trousers: "#27272a", shoes: "#78716c", glasses: true },
];

export function characterLook(characterId?: string | null) {
  return CHARACTERS.find((character) => character.id === characterId) ?? CHARACTERS[0];
}

/**
 * Everybody joins with the first look. Returns a free look for the player at `index` if someone seated earlier
 * wears the first look too, and null if they can keep it. People who join together each get a different one.
 */
export function distinctLook(usedIds: string[], index: number) {
  const first = CHARACTERS[0].id;
  const earlier = usedIds.slice(0, index).filter((id) => id === first).length;
  if (usedIds[index] !== first || earlier === 0) return null;
  const free = CHARACTERS.filter((character) => !usedIds.includes(character.id));
  return free.length > 0 ? free[(earlier - 1) % free.length].id : null;
}
