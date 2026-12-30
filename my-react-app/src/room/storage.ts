import type { SessionSettings } from "../types/session";

// Kept per browser tab, so a refresh returns to the same seat. Never store secrets here.
const SESSION_KEY = "impostor-room-session";
const SETTINGS_KEY = "impostor-room-settings";

interface RoomSession {
  roomId: string;
  roomCode: string;
}

const DEFAULT_SETTINGS: SessionSettings = {
  gameMode: "online",
  maxPlayers: 10,
  impostorCount: 1,
  gamesCount: 1,
  discussionSeconds: 180,
  votingSeconds: 45,
  currentGameNumber: 0,
  sessionComplete: false,
};

export function readSession(): RoomSession | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null") as RoomSession | null;
    return session?.roomId && session.roomCode ? session : null;
  } catch {
    return null;
  }
}

export function storeSession(session: RoomSession) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function readSettings(): SessionSettings {
  try {
    const stored = JSON.parse(sessionStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<SessionSettings>;
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function storeSettings(settings: SessionSettings) {
  sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function clearStoredRoom() {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SETTINGS_KEY);
}
