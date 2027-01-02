import { useState } from "react";
import SetupReview from "../components/home/setup-review";
import Button from "../components/shared/button";
import ErrorBanner from "../components/shared/error-banner";
import SeatEditor, { type Seat } from "../components/shared/seat-editor";
import SettingsFields, { type EditableSettings } from "../components/shared/settings-fields";
import { MODE_LABELS, t, type Language, type TranslationKey } from "../lib/i18n";
import {
  MAX_PLAYERS,
  hasDuplicateNames,
  isValidCapacity,
  isValidDiscussionSeconds,
  isValidGamesCount,
  isValidImpostorCount,
  isValidPlayerName,
  isValidVotingSeconds,
} from "../lib/validation";
import type { CreateSessionPayload, GameMode } from "../types/session";

interface SetupPageProps {
  playerName: string;
  language: Language;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  /** Mafia has its own settings page. */
  onChooseMafia: () => void;
  onCreate: (payload: CreateSessionPayload) => void;
}

const STEPS = ["stepMode", "stepSettings", "stepPlayers", "stepReview"] as const;

const MODES: [mode: GameMode, hint: TranslationKey][] = [
  ["online", "onlineHint"],
  ["local", "localHint"],
  ["pass_play", "passPlayHint"],
];

export default function SetupPage({
  playerName,
  language,
  loading,
  error,
  onBack,
  onChooseMafia,
  onCreate,
}: SetupPageProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [settings, setSettings] = useState<EditableSettings>({
    gameMode: "online",
    maxPlayers: MAX_PLAYERS,
    impostorCount: 1,
    gamesCount: 1,
    discussionSeconds: 180,
    votingSeconds: 45,
  });
  const [guests, setGuests] = useState<Seat[]>([]);

  const step = STEPS[stepIndex];
  const { gameMode, maxPlayers, impostorCount } = settings;
  const isPassPlay = gameMode === "pass_play";
  const seats: Seat[] = [{ id: "host", name: playerName, isHost: true }, ...guests];
  const names = seats.map((seat) => seat.name);
  const minPlayers = Math.max(3, impostorCount + 2);

  const settingsValid =
    isValidCapacity(maxPlayers) &&
    isValidImpostorCount(impostorCount, maxPlayers) &&
    isValidGamesCount(settings.gamesCount) &&
    isValidDiscussionSeconds(settings.discussionSeconds) &&
    isValidVotingSeconds(settings.votingSeconds);
  const playersValid =
    !isPassPlay ||
    (names.length >= minPlayers &&
      names.length <= maxPlayers &&
      names.every(isValidPlayerName) &&
      !hasDuplicateNames(names));

  const change = (values: Partial<EditableSettings>) =>
    setSettings((current) => ({ ...current, ...values }));

  const modeLabel = t(language, MODE_LABELS[gameMode]);

  return (
    <main className="app-shell min-h-screen w-full">
      <p className="gold-label">{t(language, "setupTitle")}</p>
      <h1 className="mt-2 text-3xl font-black text-[var(--text)]">{t(language, "createRoom")}</h1>
      <p className="mt-2 text-[var(--muted)]">{playerName}</p>

      <div className="mt-6 grid grid-cols-4 gap-2">
        {STEPS.map((item, index) => (
          <div
            key={item}
            className={`step-pip rounded-full px-2 py-2 text-center text-[11px] font-bold uppercase tracking-wide ${
              index === stepIndex
                ? "is-current"
                : index < stepIndex
                  ? "bg-[var(--teal)]/15 text-[#b6f3ea]"
                  : "bg-[var(--bg-elevated)] text-[var(--muted)]"
            }`}
          >
            {t(language, item)}
          </div>
        ))}
      </div>

      {step === "stepMode" && (
        <section className="phase-enter mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODES.map(([mode, hint]) => (
            <button
              key={mode}
              type="button"
              onClick={() => change({ gameMode: mode })}
              aria-pressed={gameMode === mode}
              className={`choice-card panel p-5 text-start ${gameMode === mode ? "is-selected" : ""}`}
            >
              <p className="gold-label">{t(language, MODE_LABELS[mode])}</p>
              <p className="mt-3 text-sm text-[#c9d0e4]">{t(language, hint)}</p>
            </button>
          ))}
          <button type="button" onClick={onChooseMafia} className="choice-card panel p-5 text-start">
            <p className="gold-label">{t(language, MODE_LABELS.mafia)}</p>
            <p className="mt-3 text-sm text-[#c9d0e4]">{t(language, "mafiaHint")}</p>
          </button>
        </section>
      )}

      {step === "stepSettings" && (
        <section className="phase-enter mt-8 grid gap-4 md:grid-cols-2">
          <SettingsFields language={language} settings={settings} showHints onChange={change} />
          {!settingsValid && (
            <p className="text-sm text-[var(--danger)]">{t(language, "invalidImpostors")}</p>
          )}
        </section>
      )}

      {step === "stepPlayers" && (
        <section className="panel phase-enter mt-8 space-y-4 p-6">
          <h2 className="text-xl font-bold text-[var(--text)]">{t(language, "stepPlayers")}</h2>
          <p className="text-sm text-[var(--muted)]">
            {t(
              language,
              isPassPlay
                ? "passPlayPlayersHint"
                : gameMode === "local"
                  ? "localPlayersHint"
                  : "onlinePlayersHint"
            )}
          </p>
          {isPassPlay && (
            <SeatEditor
              language={language}
              seats={seats}
              maxPlayers={maxPlayers}
              lockHost
              onAdd={(name) =>
                setGuests((current) => [...current, { id: crypto.randomUUID(), name, isHost: false }])
              }
              onRename={(id, name) =>
                setGuests((current) => current.map((seat) => (seat.id === id ? { ...seat, name } : seat)))
              }
              onRemove={(id) => setGuests((current) => current.filter((seat) => seat.id !== id))}
              onReorder={(ids) =>
                setGuests((current) =>
                  [...current].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
                )
              }
            />
          )}
          {!playersValid && (
            <p className="text-sm text-[var(--danger)]">{t(language, "passPlayPlayersInvalid")}</p>
          )}
        </section>
      )}

      {step === "stepReview" && (
        <SetupReview
          language={language}
          settings={settings}
          modeLabel={modeLabel}
          playersLabel={isPassPlay ? names.join(", ") : `${minPlayers}–${maxPlayers}`}
        />
      )}

      <ErrorBanner message={error} language={language} />

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <Button
          variant="outline"
          disabled={loading}
          onClick={() => (stepIndex === 0 ? onBack() : setStepIndex(stepIndex - 1))}
        >
          {t(language, "back")}
        </Button>
        {step === "stepReview" ? (
          <Button
            onClick={() =>
              onCreate({
                playerName,
                ...settings,
                playerNames: isPassPlay ? guests.map((seat) => seat.name) : undefined,
              })
            }
            disabled={loading || !settingsValid || !playersValid}
          >
            {t(language, loading ? "creating" : "createGame")}
          </Button>
        ) : (
          <Button
            onClick={() => setStepIndex(stepIndex + 1)}
            disabled={
              (step === "stepSettings" && !settingsValid) || (step === "stepPlayers" && !playersValid)
            }
          >
            {t(language, "next")}
          </Button>
        )}
      </div>
    </main>
  );
}
