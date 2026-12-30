import { useMemo, useState } from "react";
import CharacterPicker from "../components/lobby/character-picker";
import HostControls from "../components/lobby/host-controls";
import GameTable from "../components/game/game-table";
import ManagePlayers from "../components/game/manage-players";
import ReactionBar from "../components/game/reaction-bar";
import ReactionFeed from "../components/game/reaction-feed";
import RoomHeader from "../components/lobby/room-header";
import SharePanel from "../components/lobby/share-panel";
import Button from "../components/shared/button";
import SeatEditor from "../components/shared/seat-editor";
import SettingsBar from "../components/shared/settings-bar";
import SettingsEditor from "../components/lobby/settings-editor";
import VoicePanel, { type VoiceControls } from "../components/voice/voice-panel";
import useDistinctLooks from "../hooks/use-distinct-looks";
import type { LiveReaction } from "../hooks/use-reactions";
import type { Player } from "../types/player";
import type { Language } from "../lib/i18n";
import { MODE_LABELS, t, tf } from "../lib/i18n";
import type { SessionSettings } from "../types/session";
import { MIN_TURN_SECONDS, hasDuplicateNames } from "../lib/validation";
import ErrorBanner from "../components/shared/error-banner";

interface LobbyPageProps {
  roomCode: string;
  players: Player[];
  currentUserId: string | null;
  sessionSettings: SessionSettings;
  language: Language;
  soundEnabled: boolean;
  loading: boolean;
  error: string | null;
  connectionStatus: string;
  onToggleLanguage: () => void;
  onToggleSound: () => void;
  voice?: VoiceControls;
  matchStopped: boolean;
  reactions: LiveReaction[];
  onReact: (emoji: string) => void;
  onUpdateSettings: (settings: SessionSettings) => Promise<boolean>;
  onLeave: () => void;
  onToggleReady: () => void;
  onStartGame: () => void;
  onAddPassPlayPlayer: (name: string) => void;
  onRemovePlayer: (playerId: string) => void;
  onRenamePassPlayPlayer: (playerId: string, name: string) => void;
  onReorderPassPlayPlayers: (playerIds: string[]) => void;
  onSetCharacter: (characterId: string, playerId?: string) => void;
  onCancelRoom: () => void;
}

export default function LobbyPage({
  roomCode,
  players,
  currentUserId,
  sessionSettings,
  language,
  soundEnabled,
  loading,
  error,
  connectionStatus,
  voice,
  onToggleLanguage,
  onToggleSound,
  onLeave,
  onToggleReady,
  onStartGame,
  onAddPassPlayPlayer,
  onRemovePlayer,
  onRenamePassPlayPlayer,
  onReorderPassPlayPlayers,
  onSetCharacter,
  onCancelRoom,
  matchStopped,
  reactions,
  onReact,
  onUpdateSettings,
}: LobbyPageProps) {
  const [editingSettings, setEditingSettings] = useState(false);
  const currentPlayer = players.find((player) => player.id === currentUserId);
  const isHost = currentPlayer?.isHost ?? false;
  const isPassPlay = sessionSettings.gameMode === "pass_play";
  const minPlayers = Math.max(3, sessionSettings.impostorCount + 2);
  const enoughPlayers = players.length >= minPlayers;
  const names = players.map((player) => player.name);
  const allPlayersReady =
    isPassPlay || (enoughPlayers && players.every((player) => player.isReady));
  const canStart =
    isHost &&
    enoughPlayers &&
    players.length <= sessionSettings.maxPlayers &&
    sessionSettings.impostorCount <= players.length - 2 &&
    allPlayersReady &&
    !hasDuplicateNames(names);

  // In Pass & Play the host taps a seat to dress it.
  const [dressingId, setDressingId] = useState<string | null>(null);
  const dressedPlayer = (isPassPlay && players.find((player) => player.id === dressingId)) || currentPlayer;
  const ownSeatIds = useMemo(
    () => (isPassPlay ? players.map((player) => player.id) : currentUserId ? [currentUserId] : []),
    [isPassPlay, players, currentUserId]
  );
  useDistinctLooks(players, ownSeatIds, onSetCharacter);

  const readyCount = players.filter((player) => player.isReady).length;
  const emptySeats = players.length === 0 ? 0 : Math.max(0, sessionSettings.maxPlayers - players.length);
  const turnSeconds = Math.floor(sessionSettings.discussionSeconds / Math.max(players.length, 1));

  const canStartWhenHostReady = enoughPlayers && allPlayersReady;
  const missing = minPlayers - players.length;
  const unready = players.filter((player) => !player.isReady).map((player) => player.name);
  const startHint =
    players.length === 0
      ? t(language, "wait")
      : missing > 0
      ? tf(language, "morePlayers", { count: missing })
      : !isPassPlay && unready.length > 0
        ? tf(language, "waitingReady", { names: unready.length > 4 ? `${unready.slice(0, 3).join(", ")} +${unready.length - 3}` : unready.join(", ") })
        : t(language, isPassPlay ? "passPlayReviewHint" : "allReady");

  return (
    <main className="app-shell min-h-screen w-full">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <RoomHeader roomCode={roomCode} language={language} isHost={isHost} onLeave={onLeave} />
        <SettingsBar
          language={language}
          soundEnabled={soundEnabled}
          onToggleLanguage={onToggleLanguage}
          onToggleSound={onToggleSound}
        />
      </div>

      {connectionStatus !== "connected" && (
        <p role="status" className="notice mb-4">
          {t(language, connectionStatus === "reconnecting" ? "reconnecting" : "connecting")}
        </p>
      )}

      {matchStopped && (
        <p role="status" className="notice mb-4">
          {t(language, "matchStopped")}
        </p>
      )}

      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="gold-label">{t(language, "lobby")}</p>
          <h1 className="mt-1 text-3xl font-bold text-[var(--text)]">
            {t(language, enoughPlayers && allPlayersReady ? "tableReady" : "waitingPlayers")}
          </h1>
          <p className="mt-2 max-w-2xl text-[var(--muted)]">
            {isHost
              ? isPassPlay
                ? t(language, "passPlayPlayersHint")
                : t(language, "shareCode")
              : t(language, "waitingHost")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip label={t(language, "mode")} value={t(language, MODE_LABELS[sessionSettings.gameMode])} />
          <Chip
            label={t(language, "players")}
            value={`${players.length || "…"} / ${sessionSettings.maxPlayers}`}
          />
          <Chip label={t(language, "impostors")} value={String(sessionSettings.impostorCount)} />
          <Chip label={t(language, "games")} value={String(sessionSettings.gamesCount)} />
          {!isPassPlay && (
            <>
              <Chip label={t(language, "discussion")} value={`${sessionSettings.discussionSeconds}s`} />
              <Chip label={t(language, "voting")} value={`${sessionSettings.votingSeconds}s`} />
            </>
          )}
          {isHost && (
            <Button
              variant="outline"
              aria-expanded={editingSettings}
              onClick={() => setEditingSettings((open) => !open)}
            >
              {t(language, editingSettings ? "close" : "settingsEdit")}
            </Button>
          )}
        </div>
      </div>

      {isHost && editingSettings && (
        <SettingsEditor
          language={language}
          settings={sessionSettings}
          playerCount={players.length}
          loading={loading}
          onSave={onUpdateSettings}
          onClose={() => setEditingSettings(false)}
        />
      )}

      {isHost && !isPassPlay && turnSeconds < MIN_TURN_SECONDS && (
        <p role="status" className="notice mb-4">
          {tf(language, "shortTurns", {
            players: players.length,
            seconds: turnSeconds,
            better: players.length * MIN_TURN_SECONDS,
          })}
        </p>
      )}

      <ErrorBanner message={error} language={language} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
        <div className="min-w-0 space-y-6">
          <section className="panel lobby-table p-3 sm:p-5">
            <GameTable
              language={language}
              players={players}
              viewerId={currentUserId}
              selectedId={isPassPlay ? dressedPlayer?.id : null}
              speakingIds={voice?.speakingIds}
              reactions={reactions}
              selectableIds={isPassPlay && isHost ? ownSeatIds : []}
              onSelectPlayer={isPassPlay && isHost ? setDressingId : undefined}
              emptySeats={emptySeats}
              showReady={!isPassPlay}
            >
              <p className="text-4xl font-black text-[var(--text)] sm:text-5xl" dir="ltr">
                {players.length || "…"}
                <span className="text-xl text-[var(--muted)] sm:text-2xl"> / {sessionSettings.maxPlayers}</span>
              </p>
              <p className="text-sm font-semibold text-[var(--body)]">
                {isPassPlay
                  ? t(language, "players")
                  : tf(language, "readyCount", { ready: readyCount, total: players.length })}
              </p>
            </GameTable>
            {!isPassPlay && <ReactionBar language={language} onReact={onReact} />}
          </section>

          <CharacterPicker
            language={language}
            selectedId={dressedPlayer?.characterId}
            seatName={isPassPlay ? dressedPlayer?.name : undefined}
            onSelect={(characterId) => onSetCharacter(characterId, dressedPlayer?.id)}
          />

          {isPassPlay && isHost && (
            <section className="panel space-y-3 p-5">
              <SeatEditor
                language={language}
                seats={players}
                maxPlayers={sessionSettings.maxPlayers}
                loading={loading}
                onAdd={onAddPassPlayPlayer}
                onRename={onRenamePassPlayPlayer}
                onRemove={onRemovePlayer}
                onReorder={onReorderPassPlayPlayers}
              />
            </section>
          )}

          {voice && (
            <VoicePanel language={language} players={players} viewerId={currentUserId} controls={voice} />
          )}
        </div>

        <div className="lobby-side space-y-6">
          {!isPassPlay && (
            <div className="panel p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-semibold text-[var(--text)]">{t(language, "yourReadiness")}</h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    {currentPlayer?.isReady ? t(language, "readyToPlay") : t(language, "confirmReady")}
                  </p>
                </div>
              </div>
              <Button
                fullWidth
                variant={currentPlayer?.isReady ? "secondary" : "primary"}
                className="mt-5"
                onClick={onToggleReady}
                disabled={loading || !currentPlayer}
              >
                {currentPlayer?.isReady ? t(language, "notReady") : t(language, "imReady")}
              </Button>
            </div>
          )}

          {isHost ? (
            <HostControls
              language={language}
              hint={startHint}
              loading={loading}
              canStart={canStart}
              onStart={onStartGame}
              onCancelRoom={onCancelRoom}
            />
          ) : (
            <p className="text-center text-sm text-[var(--muted)]">
              {canStartWhenHostReady ? t(language, "waitingHost") : startHint}
            </p>
          )}

          {!isPassPlay && <SharePanel roomCode={roomCode} language={language} />}
          {!isPassPlay && isHost && players.length > 1 && (
            <ManagePlayers players={players} language={language} onRemovePlayer={onRemovePlayer} />
          )}
        </div>
      </div>

      <ReactionFeed reactions={reactions} players={players} />
    </main>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-chip">
      <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--muted)]">{label}</p>
      <p className="font-bold text-[var(--text)]" dir="ltr">
        {value}
      </p>
    </div>
  );
}
