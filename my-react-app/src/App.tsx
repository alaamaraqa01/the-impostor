
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import useRoom from "./hooks/use-room";
import useVoice from "./hooks/use-voice";
import useReactions from "./hooks/use-reactions";
import HomePage from "./pages/home-page";
import SetupPage from "./pages/setup-page";
import LoadingSpinner from "./components/shared/loading-spinner";
import ErrorBanner from "./components/shared/error-banner";
import LobbyPage from "./pages/lobby-page";
import GamePage from "./pages/game-page";
import type { CreateSessionPayload } from "./types/session";
import {
  getStoredLanguage,
  storeLanguage,
  type Language,
} from "./lib/i18n";
import {
  installAudioUnlock,
  isSoundEnabled,
  playSound,
  setSoundEnabled as storeSoundEnabled,
  unlockAudio,
} from "./lib/sound";
import { isSelectionPhase, isVotingPhase } from "./room/phases";
import { readJoinCodeFromUrl } from "./lib/share";
import { isValidPlayerName, normalizeName } from "./lib/validation";

// Mafia is a game of its own, so its code and drawings load only when somebody plays it.
const MafiaGame = lazy(() => import("./mafia/mafia-game"));
const MafiaSetup = lazy(() => import("./mafia/mafia-setup"));

const PASS_PLAY_KEY = "impostor-pass-play-handoff";

function App() {
  const room = useRoom();
  const { setActorUserId } = room;
  const [language, setLanguage] = useState<Language>(() => getStoredLanguage());
  const [soundEnabled, setSoundEnabled] = useState(() => isSoundEnabled());
  const [setupName, setSetupName] = useState<string | null>(null);
  const [setupMafia, setSetupMafia] = useState(false);
  const [passPlayIndex, setPassPlayIndex] = useState(() => {
    try {
      const raw = sessionStorage.getItem(PASS_PLAY_KEY);
      if (!raw) return 0;
      const stored = JSON.parse(raw) as { index?: number };
      return typeof stored.index === "number" ? stored.index : 0;
    } catch {
      return 0;
    }
  });
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  // True from "Hide and pass" until the action is saved and the next player is known.
  const [isPassing, setIsPassing] = useState(false);
  const [joinCode] = useState(() => readJoinCodeFromUrl());

  const voiceEnabled =
    room.players.length > 0 && ["online", "mafia"].includes(room.sessionSettings.gameMode);
  const voice = useVoice({ enabled: voiceEnabled, roomId: room.roomId });
  const reactions = useReactions(room.roomId, room.currentUserId);

  useEffect(() => {
    storeLanguage(language);
  }, [language]);

  useEffect(() => installAudioUnlock(), []);

  const isPassPlay = room.sessionSettings.gameMode === "pass_play";
  const phase = room.liveState?.phase;
  const privatePhase =
    phase === "role-reveal" ||
    isVotingPhase(phase) ||
    isSelectionPhase(phase);

  const passPlayActor = useMemo(() => {
    if (!isPassPlay) return room.currentUserId;
    // The server decides whose selection turn it is; the other private phases go round the table.
    if (room.liveState && (isSelectionPhase(phase) || phase === "discussion")) {
      return room.liveState.current_asker_user_id ?? room.currentUserId;
    }
    if (privatePhase && room.players.length > 0) {
      return room.players[passPlayIndex % room.players.length].id;
    }
    return room.currentUserId;
  }, [
    isPassPlay,
    phase,
    privatePhase,
    passPlayIndex,
    room.currentUserId,
    room.liveState,
    room.players,
  ]);

  const privacyKey = `${phase ?? ""}:${passPlayIndex}:${room.liveState?.current_asker_user_id ?? ""}`;
  const passPlayRevealed = revealedKey === privacyKey;

  useEffect(() => {
    if (passPlayActor) setActorUserId(passPlayActor);
  }, [passPlayActor, setActorUserId]);

  useEffect(() => {
    if (!room.roomId || !isPassPlay) return;
    sessionStorage.setItem(
      PASS_PLAY_KEY,
      JSON.stringify({ roomId: room.roomId, index: passPlayIndex })
    );
  }, [isPassPlay, passPlayIndex, room.roomId]);

  useEffect(() => {
    if (room.players.length > 1) void playSound("join");
  }, [room.players.length]);

  useEffect(() => {
    if (phase) void playSound("phase");
    if (phase === "results") void playSound("results");
    if (isVotingPhase(phase)) void playSound("vote");
  }, [phase]);

  const isHost =
    room.players.find((player) => player.id === room.currentUserId)?.isHost === true;
  // The start time identifies one role reveal, so the waiting message never survives into the next.
  const matchKey = room.liveState?.turn_started_at ?? null;
  const [confirmedMatch, setConfirmedMatch] = useState<string | null>(null);

  const viewerId = isPassPlay ? passPlayActor : room.currentUserId;

  const advancePassPlay = () => {
    setRevealedKey(null);
    setPassPlayIndex((current) => (current + 1) % Math.max(room.players.length, 1));
  };

  /** Runs a player's private action. In Pass & Play the screen stays covered until the next player's turn. */
  const actAndPass = async (action: () => Promise<boolean>) => {
    if (!isPassPlay) return action();
    setIsPassing(true);
    setRevealedKey(null);
    const ok = await action();
    if (ok) advancePassPlay();
    setIsPassing(false);
    return ok;
  };

  const voiceControls = voiceEnabled
    ? {
        status: voice.status,
        muted: voice.muted,
        speakingIds: voice.speakingIds,
        connectedIds: voice.connectedIds,
        micEnabledIds: voice.micEnabledIds,
        needsAudioUnlock: voice.needsAudioUnlock,
        getAudioLevel: voice.getAudioLevel,
        onToggleMute: () => void voice.toggleMute(),
        onRetry: () => {
          void unlockAudio();
          void voice.connect();
        },
        onUnlockAudio: () => void voice.unlockPlayback(),
      }
    : undefined;

  // Going back to the lobby from anywhere but the results means the match was cut short.
  const [lastPhase, setLastPhase] = useState<string | null>(null);
  const currentPhase = room.roomStatus === "playing" ? phase : undefined;
  if (!room.roomId && lastPhase !== null) setLastPhase(null);
  else if (room.roomId && currentPhase && currentPhase !== lastPhase) setLastPhase(currentPhase);

  const toggleLanguage = () => {
    setLanguage((current) => (current === "en" ? "ar" : "en"));
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    storeSoundEnabled(next);
    setSoundEnabled(next);
    void unlockAudio();
    void playSound("click");
  };

  const loadingScreen = (
    <main className="app-shell grid min-h-screen place-content-center justify-items-center">
      <LoadingSpinner />
      <ErrorBanner message={room.error} language={language} />
    </main>
  );

  // Until the players have arrived it is not known which game this room plays.
  if (room.roomCode && room.players.length === 0) return loadingScreen;

  if (room.roomCode && room.roomId && room.currentUserId && room.sessionSettings.gameMode === "mafia") {
    return (
      <Suspense fallback={loadingScreen}>
        <MafiaGame
          key={room.roomId}
          room={room}
          roomId={room.roomId}
          roomCode={room.roomCode}
          userId={room.currentUserId}
          language={language}
          soundEnabled={soundEnabled}
          reactions={reactions.reactions}
          voice={voiceControls}
          restrictVoice={voice.restrict}
          onToggleLanguage={toggleLanguage}
          onToggleSound={toggleSound}
          onReact={(emoji) => void reactions.sendReaction(emoji)}
        />
      </Suspense>
    );
  }

  if (room.roomCode && room.roomStatus === "playing") {
    return (
      <GamePage
        room={room}
        roomCode={room.roomCode}
        viewerId={viewerId}
        isRoomHost={isHost}
        isPassPlay={isPassPlay}
        isPassing={isPassing}
        passPlayRevealed={passPlayRevealed}
        roleConfirmed={!isPassPlay && matchKey !== null && confirmedMatch === matchKey}
        language={language}
        soundEnabled={soundEnabled}
        reactions={reactions.reactions}
        voice={voiceControls}
        onToggleLanguage={toggleLanguage}
        onToggleSound={toggleSound}
        onReact={(emoji) => void reactions.sendReaction(emoji)}
        onRevealPassPlay={() => setRevealedKey(privacyKey)}
        onConfirmRole={async () => {
          const ok = await actAndPass(room.confirmRoleSeen);
          if (ok && !isPassPlay) setConfirmedMatch(matchKey);
        }}
        onSubmitVote={async () => {
          if (await actAndPass(room.submitVote)) void playSound("vote");
        }}
        onSubmitGuess={async (word) => {
          if (await room.submitImpostorGuess(word)) void playSound("guess");
        }}
        onConfirmSelection={() => void room.confirmSelection()}
      />
    );
  }

  if (room.roomCode) {
    return (
      <LobbyPage
        roomCode={room.roomCode}
        players={room.players}
        currentUserId={room.currentUserId}
        sessionSettings={room.sessionSettings}
        language={language}
        soundEnabled={soundEnabled}
        loading={room.loading}
        error={room.error}
        connectionStatus={room.connectionStatus}
        matchStopped={lastPhase !== null && lastPhase !== "results"}
        voice={voiceControls}
        reactions={reactions.reactions}
        onReact={(emoji) => void reactions.sendReaction(emoji)}
        onUpdateSettings={room.updateSettings}
        onToggleLanguage={toggleLanguage}
        onToggleSound={toggleSound}
        onLeave={room.leaveRoom}
        onToggleReady={() => {
          void playSound("ready");
          void room.toggleReady();
        }}
        onStartGame={() => {
          void playSound("start");
          void room.startGame();
        }}
        onAddPassPlayPlayer={room.addPassPlayPlayer}
        onRemovePlayer={isPassPlay ? room.removePassPlayPlayer : room.removePlayer}
        onRenamePassPlayPlayer={room.renamePassPlayPlayer}
        onReorderPassPlayPlayers={room.reorderPassPlayPlayers}
        onSetCharacter={room.setCharacter}
        onCancelRoom={room.cancelRoom}
      />
    );
  }

  if (setupName && setupMafia) {
    return (
      <Suspense fallback={loadingScreen}>
        <MafiaSetup
          language={language}
          loading={room.loading}
          error={room.error}
          onBack={() => {
            setSetupMafia(false);
            setSetupName(null);
          }}
          onCreate={(settings) => {
            void unlockAudio();
            void playSound("click");
            void room.createMafiaRoom(setupName, settings).then((ok) => {
              if (ok) {
                setSetupMafia(false);
                setSetupName(null);
              }
            });
          }}
        />
      </Suspense>
    );
  }

  if (setupName) {
    return (
      <SetupPage
        playerName={setupName}
        language={language}
        loading={room.loading}
        error={room.error}
        onBack={() => setSetupName(null)}
        onChooseMafia={() => setSetupMafia(true)}
        onCreate={(payload: CreateSessionPayload) => {
          void unlockAudio();
          void playSound("click");
          void room.createRoom(payload).then((code) => {
            if (code) setSetupName(null);
          });
        }}
      />
    );
  }

  return (
    <HomePage
      language={language}
      soundEnabled={soundEnabled}
      initialJoinCode={joinCode}
      onToggleLanguage={toggleLanguage}
      onToggleSound={toggleSound}
      loading={room.loading}
      error={room.error}
      onStartSetup={(name) => {
        if (!isValidPlayerName(name)) return;
        void unlockAudio();
        void playSound("click");
        setSetupName(normalizeName(name));
      }}
      onPlayMafia={(name) => {
        if (!isValidPlayerName(name)) return;
        void unlockAudio();
        void playSound("click");
        setSetupMafia(true);
        setSetupName(normalizeName(name));
      }}
      onJoinRoom={(code, name) => {
        if (!isValidPlayerName(name)) return;
        void unlockAudio();
        void playSound("join");
        void room.joinRoom(code, name);
      }}
    />
  );
}

export default App;
