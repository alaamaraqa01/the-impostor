import { useEffect, useState } from "react";
import Button from "../components/shared/button";
import ErrorBanner from "../components/shared/error-banner";
import LoadingSpinner from "../components/shared/loading-spinner";
import SettingsBar from "../components/shared/settings-bar";
import RoomHeader from "../components/lobby/room-header";
import QuestionPanel from "../components/game/question-panel";
import DiscussionPanel from "../components/game/discussion-panel";
import GameTable from "../components/game/game-table";
import GuessPanel from "../components/game/guess-panel";
import HelpPanel from "../components/game/help-panel";
import HostDecisionPanel from "../components/game/host-decision-panel";
import ManagePlayers from "../components/game/manage-players";
import PassPlayCover from "../components/game/pass-play-cover";
import PassPlayGate from "../components/game/pass-play-gate";
import PhaseHeader from "../components/game/phase-header";
import ReactionBar from "../components/game/reaction-bar";
import ReactionFeed from "../components/game/reaction-feed";
import ResultsPanel from "../components/game/results-panel";
import RolePanel from "../components/game/role-panel";
import TurnBanner from "../components/game/turn-banner";
import SelectionPanel from "../components/game/selection-panel";
import VotingPanel from "../components/game/voting-panel";
import WordPeek from "../components/game/word-peek";
import VoicePanel, { type VoiceControls } from "../components/voice/voice-panel";
import type { Room } from "../hooks/use-room";
import useQuestionStep from "../hooks/use-question-step";
import type { LiveReaction } from "../hooks/use-reactions";
import { t, tf, type Language } from "../lib/i18n";
import { playSound } from "../lib/sound";
import { isSelectionPhase, isVotingPhase } from "../room/phases";
import { currentTurn, questionOrder } from "../room/turn";

interface GamePageProps {
  room: Room;
  roomCode: string;
  /** Whose view this is: the player on this device, or the seat holding it in Pass & Play. */
  viewerId: string | null;
  isRoomHost: boolean;
  isPassPlay: boolean;
  /** A Pass & Play action is being saved: show nobody's screen. */
  isPassing: boolean;
  passPlayRevealed: boolean;
  roleConfirmed: boolean;
  language: Language;
  soundEnabled: boolean;
  reactions: LiveReaction[];
  voice?: VoiceControls;
  onToggleLanguage: () => void;
  onToggleSound: () => void;
  onReact: (emoji: string) => void;
  onRevealPassPlay: () => void;
  onConfirmRole: () => void;
  onSubmitVote: () => void;
  onSubmitGuess: (word: string) => void;
  onConfirmSelection: () => void;
}

const WARNING_SECONDS = 10;

function formatTime(seconds: number) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

export default function GamePage({
  room,
  roomCode,
  viewerId,
  isRoomHost,
  isPassPlay,
  isPassing,
  passPlayRevealed,
  roleConfirmed,
  language,
  soundEnabled,
  reactions,
  voice,
  onToggleLanguage,
  onToggleSound,
  onReact,
  onRevealPassPlay,
  onConfirmRole,
  onSubmitVote,
  onSubmitGuess,
  onConfirmSelection,
}: GamePageProps) {
  const { gameState, liveState, players, sessionSettings, expirePhase, clockOffsetMs } = room;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(interval);
  }, []);

  const phase = liveState?.phase;
  const startedAt = liveState?.turn_started_at ? Date.parse(liveState.turn_started_at) : null;
  const duration = liveState?.turn_duration_seconds ?? 60;
  // The server clears the start time in phases without a limit. One shared device has no limits at all:
  // people move on with the buttons.
  const isTimed = startedAt !== null && phase !== "results" && !isPassPlay;
  const remaining = isTimed
    ? Math.min(duration, Math.max(0, Math.ceil(duration - (now + clockOffsetMs - startedAt) / 1000)))
    : 0;
  const hasExpired = isTimed && remaining === 0;
  const isWarning = isTimed && remaining <= WARNING_SECONDS;

  // The host's device reports an expired timer first. The others follow shortly after,
  // so a missing host does not freeze the table.
  useEffect(() => {
    if (!hasExpired) return;
    const report = () => void expirePhase();
    const first = window.setTimeout(report, isRoomHost ? 0 : 2000);
    const retry = window.setInterval(report, 5000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(retry);
    };
  }, [hasExpired, isRoomHost, phase, startedAt, expirePhase]);

  const isLastSeconds = isTimed && remaining > 0 && remaining <= 5;
  useEffect(() => {
    if (isLastSeconds) void playSound("click");
  }, [isLastSeconds, remaining]);

  const questions = questionOrder(room.roundQuestions, startedAt ?? 0);
  const [questionStep, finishQuestion] = useQuestionStep(`${room.roomId}:${liveState?.turn_started_at}`);
  // In Pass & Play the questions of Rounds 2 and 3 were asked while choosing, so only talking is left.
  const isAsking = phase === "discussion" && liveState?.current_round === 1;
  const turn =
    phase !== "discussion" || startedAt === null
      ? null
      : isPassPlay
        ? isAsking && questionStep < questions.length
          ? { ...questions[questionStep], number: questionStep + 1, secondsLeft: null }
          : null
        : hasExpired
          ? null
          : currentTurn(questions, (now + clockOffsetMs - startedAt) / 1000, duration);
  // In Pass & Play the discussion belongs to the whole table, so nobody is "you".
  const isMyQuestion = !isPassPlay && turn?.askerId === viewerId;
  useEffect(() => {
    if (isMyQuestion) void playSound("ready");
  }, [isMyQuestion]);

  const topBar = (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <RoomHeader roomCode={roomCode} language={language} isHost={isRoomHost} onLeave={room.leaveRoom} />
      <SettingsBar
        language={language}
        soundEnabled={soundEnabled}
        onToggleLanguage={onToggleLanguage}
        onToggleSound={onToggleSound}
      />
    </div>
  );

  const isVoting = isVotingPhase(phase);
  const isSelection = isSelectionPhase(phase);
  const isMyTurn = isSelection && liveState?.current_asker_user_id === viewerId;
  const viewer = players.find((player) => player.id === viewerId);

  const isPrivate = phase === "role-reveal" || isVoting;
  if (isPassPlay && isPrivate && viewer && !passPlayRevealed) {
    return (
      <main className="app-shell min-h-screen w-full">
        {topBar}
        {isPassing ? (
          <PassPlayCover language={language} />
        ) : (
          <PassPlayGate language={language} player={viewer} onReveal={onRevealPassPlay} />
        )}
        <ErrorBanner message={room.error} language={language} />
      </main>
    );
  }

  if (!gameState || !liveState || !phase) {
    return (
      <main className="app-shell flex min-h-screen w-full flex-col items-center justify-center text-center">
        <LoadingSpinner />
        <h1 className="mt-4 text-xl font-bold text-[var(--text)]">{t(language, "preparing")}</h1>
        <ErrorBanner message={room.error} language={language} />
        <Button variant="outline" className="mt-6" onClick={room.leaveRoom}>
          {t(language, "leave")}
        </Button>
      </main>
    );
  }

  const round = liveState.current_round;
  const asker = players.find((player) => player.id === liveState.current_asker_user_id);
  const selectionRound = phase === "round3-selection" ? 3 : 2;
  const hasTable = phase === "discussion" || isVoting || isSelection || phase === "host-decision";

  const copy = {
    "role-reveal": [t(language, "roleTitle"), t(language, "roleHint")],
    discussion: [
      tf(language, "discussionTitle", { round }),
      t(
        language,
        sessionSettings.gameMode === "online"
          ? "discussionOnline"
          : isPassPlay && isAsking
            ? "questionsHint"
            : "discussionLocal"
      ),
    ],
    "voting-1": [tf(language, "votingTitle", { round: 1 }), t(language, "votingHint")],
    "voting-2": [tf(language, "votingTitle", { round: 2 }), t(language, "votingHint")],
    "voting-3": [tf(language, "votingTitle", { round: 3 }), t(language, "votingHint")],
    "voting-final": [t(language, "finalVote"), t(language, "votingHint")],
    "round2-selection": [tf(language, "selectionTitle", { round: 2 }), t(language, isPassPlay ? "questionsHint" : "selectionHint")],
    "round3-selection": [tf(language, "selectionTitle", { round: 3 }), t(language, isPassPlay ? "questionsHint" : "selectionHint")],
    "host-decision": [t(language, "decisionTitle"), t(language, "decisionHint")],
    "impostor-guess": [t(language, "guessTitle"), t(language, "guessHint")],
    results: [t(language, "resultsTitle"), t(language, "resultsHint")],
  }[phase];

  const nameOf = (id: string | null | undefined) => players.find((player) => player.id === id)?.name ?? "...";
  const askerId = turn?.askerId ?? liveState.current_asker_user_id;
  const targetId = turn?.targetId ?? (isSelection ? liveState.current_target_user_id : null);
  const isAskedNow = !isPassPlay && turn?.targetId === viewerId;
  const tableStatus = hasExpired
    ? t(language, "timeUp")
    : turn
      ? tf(language, "turnStatus", { asker: nameOf(turn.askerId), target: nameOf(turn.targetId) })
      : phase === "discussion"
        ? t(language, "discussionStatus")
        : isVoting
          ? t(language, "votingStatus")
          : isSelection
            ? isPassPlay && targetId
              ? tf(language, "turnStatus", { asker: nameOf(askerId), target: nameOf(targetId) })
              : tf(language, "selectionWait", { name: nameOf(askerId) })
            : t(language, "decisionStatus");
  const tableSeconds = turn?.secondsLeft ?? remaining;
  const isTableUrgent = turn ? tableSeconds <= 5 : isWarning;

  return (
    <main className="app-shell min-h-screen w-full">
      {topBar}

      {sessionSettings.gamesCount > 1 && (
        <p className="mb-3 text-center text-sm text-[var(--muted)]">
          {t(language, "gameOf")} {sessionSettings.currentGameNumber} {t(language, "of")}{" "}
          {sessionSettings.gamesCount}
        </p>
      )}

      {room.connectionStatus !== "connected" && (
        <p role="status" className="notice mb-4">
          {t(language, room.connectionStatus === "reconnecting" ? "reconnecting" : "connecting")}
        </p>
      )}

      <PhaseHeader
        language={language}
        phase={phase}
        round={round}
        title={copy[0]}
        instruction={copy[1]}
        timer={isTimed && !hasTable ? formatTime(remaining) : null}
        timeLeft={isTimed ? remaining / duration : null}
        isWarning={isWarning}
      />

      <ErrorBanner message={room.error} language={language} />

      {isMyQuestion && turn && (
        <TurnBanner
          tone="ask"
          title={t(language, "yourTurn")}
          text={tf(language, "yourTurnAsk", { name: nameOf(turn.targetId) })}
        />
      )}
      {isAskedNow && turn && (
        <TurnBanner
          tone="asked"
          title={t(language, "answerTurn")}
          text={tf(language, "answerTurnHint", { name: nameOf(turn.askerId) })}
        />
      )}
      {isMyTurn && !isPassPlay && <TurnBanner tone="ask" title={t(language, "yourTurn")} text={t(language, "yourTurnChoose")} />}

      <div key={`${phase}:${round}`} className="phase-enter">
        {/* Above the table, so the button is in view on a phone. */}
        {phase === "discussion" && isPassPlay && !(isAsking && questions.length === 0) && (
          <QuestionPanel
            language={language}
            asker={turn ? nameOf(turn.askerId) : null}
            target={turn ? nameOf(turn.targetId) : null}
            busy={room.loading}
            canSkip
            onFinished={finishQuestion}
            onVote={() => void room.endDiscussion()}
          />
        )}

        {isSelection && isPassPlay && (
          <QuestionPanel
            language={language}
            asker={nameOf(askerId)}
            target={targetId ? nameOf(targetId) : null}
            rule={t(language, selectionRound === 2 ? "selectionRule2" : "selectionRule3")}
            busy={!room.selectionSaved || room.isSavingSelection || room.isConfirmingSelection}
            onFinished={onConfirmSelection}
            onVote={() => undefined}
          />
        )}

        {hasTable && (
          <GameTable
            language={language}
            players={players}
            viewerId={isPassPlay && !isPrivate ? null : viewerId}
            askerId={askerId}
            targetId={targetId}
            selectedId={isVoting ? room.selectedVote : null}
            speakingIds={voice?.speakingIds ?? []}
            reactions={reactions}
            selectableIds={
              isVoting
                ? players.filter((player) => player.id !== viewerId).map((player) => player.id)
                : isMyTurn
                  ? room.candidates.map((candidate) => candidate.user_id)
                  : []
            }
            onSelectPlayer={isVoting ? room.selectVote : isMyTurn ? room.selectPlayer : undefined}
          >
            {isTimed && (
              <p
                role="timer"
                dir="ltr"
                className={`text-4xl font-black tabular-nums sm:text-5xl ${
                  isTableUrgent ? "is-urgent text-[var(--danger)]" : "text-[var(--text)]"
                }`}
              >
                {formatTime(tableSeconds)}
              </p>
            )}
            <p className="text-sm font-semibold text-[var(--text)] sm:text-base">{tableStatus}</p>
            {turn && (
              <p className="text-xs text-[var(--muted)]">
                {tf(language, "turnCount", { number: turn.number, total: questions.length })}
                {isTimed && ` · ${tf(language, "roundEnds", { time: formatTime(remaining) })}`}
              </p>
            )}
          </GameTable>
        )}

        {hasTable && !isPassPlay && <ReactionBar language={language} onReact={onReact} />}

        {phase === "role-reveal" && (
          <RolePanel
            language={language}
            gameState={gameState}
            isPassPlay={isPassPlay}
            confirmed={roleConfirmed}
            loading={room.loading}
            onConfirm={onConfirmRole}
          />
        )}

        {phase === "discussion" && isRoomHost && !isPassPlay && (
          <DiscussionPanel language={language} loading={room.loading} onEnd={() => void room.endDiscussion()} />
        )}

        {isVoting && (
          <VotingPanel
            language={language}
            players={players}
            votingStatus={room.votingStatus}
            myVote={room.myVote}
            selectedVote={room.selectedVote}
            submitting={room.isSubmittingVote}
            onSubmit={onSubmitVote}
          />
        )}

        {isSelection && !isPassPlay && (
          <SelectionPanel
            language={language}
            round={selectionRound}
            players={players}
            asker={asker}
            isMyTurn={isMyTurn}
            viewerId={viewerId}
            candidates={room.candidates}
            status={room.selectionStatus}
            selectedId={room.currentSelectionTargetId}
            saved={room.selectionSaved}
            saving={room.isSavingSelection}
            confirming={room.isConfirmingSelection}
            onSelect={(id) => void room.selectPlayer(id)}
            onConfirm={onConfirmSelection}
          />
        )}

        {phase === "host-decision" && (
          <HostDecisionPanel
            language={language}
            canDecide={isRoomHost}
            deciding={room.isDecidingRound3}
            onDecide={(startRound3) => void room.decideRound3(startRound3)}
          />
        )}

        {phase === "impostor-guess" && (
          <GuessPanel
            language={language}
            impostors={players.filter((player) => room.revealedImpostorIds.includes(player.id))}
            isGuesser={isPassPlay || (room.guessState?.isImpostor ?? gameState.isImpostor)}
            hasGuessed={room.guessState?.hasGuessed === true}
            options={room.impostorWordOptions}
            submitting={room.isSubmittingGuess}
            onSubmit={onSubmitGuess}
          />
        )}

        {phase === "results" && (
          <ResultsPanel
            language={language}
            results={room.gameResults}
            rankings={room.sessionRankings}
            players={players}
            viewerId={isPassPlay ? null : viewerId}
            viewerIsImpostor={gameState.isImpostor}
            isHost={isRoomHost}
            sessionComplete={sessionSettings.sessionComplete}
            isPlayingAgain={room.isPlayingAgain}
            onStartNextGame={room.startNextGame}
            onPlayAgain={() => void room.playAgain()}
          />
        )}
      </div>

      <ReactionFeed reactions={reactions} players={players} />

      <div className="mt-6 flex flex-wrap items-start gap-3">
        {!isPassPlay && phase !== "role-reveal" && phase !== "results" && (
          <WordPeek language={language} gameState={gameState} />
        )}
        <HelpPanel language={language} />
        {isRoomHost && !isPassPlay && phase !== "results" && (
          <ManagePlayers players={players} language={language} onRemovePlayer={(id) => void room.removePlayer(id)} />
        )}
      </div>

      {voice && (
        <div className="mt-6">
          <VoicePanel language={language} players={players} viewerId={viewerId} controls={voice} />
        </div>
      )}
    </main>
  );
}
