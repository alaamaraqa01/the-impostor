import type {
  GameResults,
  GameState,
  ImpostorGuessState,
  LiveGameState,
  RoundQuestion,
  SelectionCandidate,
  SelectionStatus,
  VotingStatus,
} from "../types/game";
import type { Player } from "../types/player";
import type { SessionRanking, SessionSettings } from "../types/session";
import { isSelectionPhase, isVotingPhase } from "./phases.ts";
import { clearStoredRoom, readSettings } from "./storage.ts";

export interface RoomState {
  roomId: string | null;
  roomCode: string | null;
  roomStatus: "waiting" | "playing";
  sessionSettings: SessionSettings;
  players: Player[];
  /** The signed-in user of this device. */
  currentUserId: string | null;
  /** Whom the device acts for: the seat holding it in Pass & Play, otherwise the user. */
  actorUserId: string | null;

  gameState: GameState | null;
  liveState: LiveGameState | null;
  roundQuestions: RoundQuestion[];

  candidates: SelectionCandidate[];
  selectionStatus: SelectionStatus | null;
  currentSelectionTargetId: string | null;
  selectionSaved: boolean;
  isSavingSelection: boolean;
  isConfirmingSelection: boolean;
  isDecidingRound3: boolean;

  votingStatus: VotingStatus | null;
  myVote: string | null;
  selectedVote: string | null;
  isSubmittingVote: boolean;

  guessState: ImpostorGuessState | null;
  impostorWordOptions: string[];
  /** Pass & Play only, and only during the guess: who the table is shown as the Impostor. */
  revealedImpostorIds: string[];
  isSubmittingGuess: boolean;

  gameResults: GameResults | null;
  sessionRankings: SessionRanking[];
  isPlayingAgain: boolean;

  loading: boolean;
  error: string | null;
  connectionStatus: "connecting" | "connected" | "reconnecting";
  clockOffsetMs: number;
}

type RequestKind = "room" | "live" | "game" | "selection" | "voting" | "guess" | "words";

const NO_SELECTION = {
  candidates: [],
  selectionStatus: null,
  currentSelectionTargetId: null,
  selectionSaved: false,
} satisfies Partial<RoomState>;

const NO_VOTE = {
  votingStatus: null,
  myVote: null,
  selectedVote: null,
  isSubmittingVote: false,
} satisfies Partial<RoomState>;

const NO_GUESS = { guessState: null, impostorWordOptions: [], revealedImpostorIds: [] } satisfies Partial<RoomState>;

const initialState = (): RoomState => ({
  roomId: null,
  roomCode: null,
  roomStatus: "waiting",
  sessionSettings: readSettings(),
  players: [],
  currentUserId: null,
  actorUserId: null,
  gameState: null,
  liveState: null,
  roundQuestions: [],
  ...NO_SELECTION,
  isSavingSelection: false,
  isConfirmingSelection: false,
  isDecidingRound3: false,
  ...NO_VOTE,
  ...NO_GUESS,
  isSubmittingGuess: false,
  gameResults: null,
  sessionRankings: [],
  isPlayingAgain: false,
  loading: false,
  error: null,
  connectionStatus: "connecting",
  clockOffsetMs: 0,
});

/** Everything this device knows about its room. React only reads it, through useRoom. */
export function createRoomStore() {
  let state = initialState();
  const listeners = new Set<() => void>();
  const latestRequest: Partial<Record<RequestKind, number>> = {};

  const get = () => state;

  const set = (patch: Partial<RoomState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  /** Makes every running request of these kinds count as outdated. */
  const cancel = (...kinds: RequestKind[]) => {
    for (const kind of kinds) latestRequest[kind] = (latestRequest[kind] ?? 0) + 1;
  };

  /**
   * Starts a request. The returned check turns false when a newer request of the same kind
   * starts, the room changes, or (for private data) the device passes to another seat.
   */
  const begin = (kind: RequestKind, isPrivate = false) => {
    cancel(kind);
    const request = latestRequest[kind];
    const { roomId, actorUserId } = state;
    return () =>
      latestRequest[kind] === request &&
      state.roomId === roomId &&
      (!isPrivate || state.actorUserId === actorUserId);
  };

  const applyLiveState = (next: LiveGameState | null) => {
    const previous = state.liveState?.phase;
    const phase = next?.phase;
    const patch: Partial<RoomState> = { liveState: next };

    if (previous !== phase) patch.error = null;
    // A new match: never show last game's role while the new one loads.
    if (previous === "results" && phase === "role-reveal") {
      patch.gameState = null;
      patch.gameResults = null;
    }
    if (phase !== "discussion") patch.roundQuestions = [];

    if (phase !== "impostor-guess") {
      cancel("guess", "words");
      Object.assign(patch, NO_GUESS);
    }
    if (next && isSelectionPhase(phase)) {
      const target = next.current_target_user_id;
      patch.currentSelectionTargetId = target;
      // The options belong to one asker. The next one's are on their way.
      if (next.current_asker_user_id !== state.liveState?.current_asker_user_id || previous !== phase) patch.candidates = [];
      patch.selectionSaved = Boolean(target) && next.current_asker_user_id === state.actorUserId;
    } else {
      cancel("selection");
      Object.assign(patch, NO_SELECTION);
    }
    // Also between two votes in a row: a choice from Round 3 must not carry into the final vote.
    if (!isVotingPhase(phase) || previous !== phase) {
      cancel("voting");
      Object.assign(patch, NO_VOTE);
    }
    set(patch);
  };

  /** Hands the device to another seat and forgets the previous seat's secrets at once. */
  const setActor = (actorUserId: string | null) => {
    cancel("game", "voting", "guess", "words");
    set({ actorUserId, gameState: null, ...NO_VOTE, ...NO_GUESS });
  };

  const openRoom = (
    patch: Pick<RoomState, "roomId" | "roomCode" | "currentUserId"> & Partial<RoomState>
  ) => {
    applyLiveState(null);
    set({
      actorUserId: patch.currentUserId,
      roomStatus: "waiting",
      players: [],
      gameState: null,
      gameResults: null,
      sessionRankings: [],
      connectionStatus: "connecting",
      ...patch,
    });
  };

  const closeRoom = (error: string | null = null) => {
    clearStoredRoom();
    openRoom({ roomId: null, roomCode: null, currentUserId: null, sessionSettings: readSettings(), error });
  };

  return { get, set, subscribe, begin, cancel, applyLiveState, setActor, openRoom, closeRoom };
}

export type RoomStore = ReturnType<typeof createRoomStore>;
