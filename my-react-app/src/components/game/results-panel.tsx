import { useEffect, useState } from "react";
import Button from "../shared/button";
import Leaderboard from "./leaderboard";
import type { GameResults } from "../../types/game";
import type { Player } from "../../types/player";
import type { SessionRanking } from "../../types/session";
import { t, tf, type Language } from "../../lib/i18n";

interface ResultsPanelProps {
  language: Language;
  results: GameResults | null;
  rankings: SessionRanking[];
  players: Player[];
  /** Null in Pass & Play: the result belongs to the whole table. */
  viewerId: string | null;
  viewerIsImpostor: boolean;
  isHost: boolean;
  sessionComplete: boolean;
  isPlayingAgain: boolean;
  onStartNextGame: () => void;
  onPlayAgain: () => void;
}

const NEXT_GAME_SECONDS = 12;
// If the host has gone, the server lets anyone continue after 20 seconds.
const HOST_ABSENT_SECONDS = 24;

export default function ResultsPanel({
  language,
  results,
  rankings,
  players,
  viewerId,
  viewerIsImpostor,
  isHost,
  sessionComplete,
  isPlayingAgain,
  onStartNextGame,
  onPlayAgain,
}: ResultsPanelProps) {
  const [elapsed, setElapsed] = useState(0);
  const ready = results !== null;
  const startAt = isHost ? NEXT_GAME_SECONDS : HOST_ABSENT_SECONDS;
  // Tries again every 10 seconds, in case a request was lost.
  const isDue =
    ready && !sessionComplete && elapsed >= startAt && (elapsed - startAt) % 10 === 0;

  useEffect(() => {
    if (!ready || sessionComplete) return;
    const timer = window.setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [ready, sessionComplete]);

  useEffect(() => {
    if (isDue) onStartNextGame();
  }, [isDue, onStartNextGame]);

  if (!results) {
    return (
      <p role="status" className="mt-8 text-center text-[var(--muted)]">
        {t(language, "resultsLoading")}
      </p>
    );
  }

  const impostorWon = results.winner === "impostor";
  const viewerWon = viewerIsImpostor === impostorWon;
  const teamResult = t(language, impostorWon ? "impostorWins" : "playersWin");
  const champions = rankings.filter((row) => row.rank === 1 && row.totalPoints > 0);

  return (
    <section
      className={`panel results-card mx-auto mt-6 w-full max-w-3xl p-6 text-center sm:p-8 ${
        (viewerId ? viewerWon : !impostorWon) ? "is-good-end" : "is-bad-end"
      }`}
    >
      {viewerId && <p className="gold-label">{teamResult}</p>}
      <h2 className="results-title mt-2 text-4xl font-black sm:text-5xl">
        {viewerId ? t(language, viewerWon ? "youWin" : "youLose") : teamResult}
      </h2>

      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        <Fact label={t(language, "theImpostor")} value={results.impostorName ?? "?"} tone="text-[var(--impostor)]" />
        <Fact label={t(language, "secretWord")} value={results.secretWord ?? "?"} />
        <Fact
          label={t(language, "theGuess")}
          value={results.impostorGuess ?? t(language, "noGuess")}
          note={results.impostorGuess ? t(language, results.guessCorrect ? "correct" : "incorrect") : undefined}
        />
      </dl>

      {rankings.length > 0 && (
        <div className="mt-8 text-start">
          <h3 className="gold-label">{t(language, "ranking")}</h3>
          <Leaderboard language={language} rankings={rankings} players={players} viewerId={viewerId} />
          {sessionComplete && champions.length > 0 && (
            <p className="mt-5 text-center text-xl font-black text-[var(--gold-soft)]">
              🏆 {t(language, "winner")}: {champions.map((row) => row.displayName).join(", ")}
            </p>
          )}
        </div>
      )}

      {!sessionComplete && (
        <p className="mt-6 text-sm text-[var(--gold-soft)]" aria-live="off">
          {elapsed < NEXT_GAME_SECONDS
            ? tf(language, "nextGameIn", { seconds: NEXT_GAME_SECONDS - elapsed })
            : t(language, "nextGame")}
        </p>
      )}

      {isHost && (
        <div className="mt-5 grid gap-3">
          {!sessionComplete && (
            <Button fullWidth onClick={onStartNextGame}>
              {t(language, "nextGameNow")}
            </Button>
          )}
          <Button
            fullWidth
            variant={sessionComplete ? "primary" : "outline"}
            onClick={onPlayAgain}
            disabled={isPlayingAgain}
          >
            {isPlayingAgain
              ? t(language, "wait")
              : t(language, sessionComplete ? "playAgain" : "backToLobby")}
          </Button>
        </div>
      )}
      {!isHost && sessionComplete && (
        <p className="mt-6 text-sm text-[var(--muted)]">{t(language, "decisionStatus")}</p>
      )}
    </section>
  );
}

function Fact({
  label,
  value,
  note,
  tone = "text-[var(--text)]",
}: {
  label: string;
  value: string;
  note?: string;
  tone?: string;
}) {
  return (
    <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className={`mt-1 text-lg font-bold break-words ${tone}`}>
        {value}
        {note && <span className="block text-xs font-normal text-[var(--muted)]">{note}</span>}
      </dd>
    </div>
  );
}
