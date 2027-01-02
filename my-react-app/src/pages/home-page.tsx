import { lazy, Suspense, useState } from "react";
import Input from "../components/shared/input";
import JoinRoomCard from "../components/home/join-room-card";
import CreateRoomCard from "../components/home/create-room-card";
import SettingsBar from "../components/shared/settings-bar";
import ErrorBanner from "../components/shared/error-banner";
import type { Language } from "../lib/i18n";
import { t, translateMessage } from "../lib/i18n";
import HelpPanel from "../components/game/help-panel";
import { playerNameError } from "../lib/validation";

const MafiaHomeCard = lazy(() => import("../mafia/home-card"));

interface HomePageProps {
  language: Language;
  soundEnabled: boolean;
  initialJoinCode?: string;
  loading?: boolean;
  error?: string | null;
  onToggleLanguage: () => void;
  onToggleSound: () => void;
  onStartSetup: (name: string) => void;
  onPlayMafia: (name: string) => void;
  onJoinRoom: (code: string, name: string) => void;
}

const NAME_KEY = "impostor-player-name";

export default function HomePage({
  language,
  soundEnabled,
  initialJoinCode = "",
  loading = false,
  error = null,
  onToggleLanguage,
  onToggleSound,
  onStartSetup,
  onPlayMafia,
  onJoinRoom,
}: HomePageProps) {
  const [playerName, setPlayerName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  const [nameTouched, setNameTouched] = useState(false);
  const nameError = playerNameError(playerName);
  const isNameValid = !nameError;

  return (
    <main className="app-shell flex min-h-screen w-full flex-col justify-center">
      <SettingsBar
        language={language}
        soundEnabled={soundEnabled}
        onToggleLanguage={onToggleLanguage}
        onToggleSound={onToggleSound}
      />
      <div className="mb-10 mt-6">
        <h1 className="hero-title text-5xl font-black tracking-tight sm:text-6xl">
          {t(language, "title")}
        </h1>
        <p className="mt-4 max-w-3xl text-lg text-[var(--muted)]">{t(language, "tagline")}</p>
      </div>

      <div className="mb-8 w-full">
        <Input
          label={t(language, "yourName")}
          placeholder={t(language, "enterName")}
          value={playerName}
          onChange={(event) => {
            setPlayerName(event.target.value);
            localStorage.setItem(NAME_KEY, event.target.value);
          }}
          onBlur={() => setNameTouched(true)}
          maxLength={20}
          error={nameTouched && nameError ? translateMessage(language, nameError) : undefined}
          autoComplete="nickname"
        />
      </div>

      <div className="grid w-full gap-6 md:grid-cols-2">
        <CreateRoomCard
          language={language}
          onCreateRoom={() => {
            setNameTouched(true);
            if (!isNameValid) return;
            onStartSetup(playerName.trim());
          }}
          loading={!isNameValid || loading}
        />
        <JoinRoomCard
          language={language}
          initialCode={initialJoinCode}
          disabled={!isNameValid || loading}
          onNeedName={() => setNameTouched(true)}
          onJoinRoom={(code) => onJoinRoom(code, playerName.trim())}
        />
      </div>

      <Suspense fallback={<div className="mt-6 min-h-52" />}>
        <MafiaHomeCard
          language={language}
          disabled={!isNameValid || loading}
          onPlay={() => onPlayMafia(playerName.trim())}
        />
      </Suspense>

      {!isNameValid && (
        <p className="mt-5 text-sm text-[var(--muted)]">{t(language, "nameHint")}</p>
      )}
      {loading && (
        <p role="status" className="mt-4 text-center text-sm text-[var(--gold-soft)]">
          {t(language, "joining")}
        </p>
      )}
      <ErrorBanner message={error} language={language} />
      <div className="mt-8">
        <HelpPanel language={language} label="howToPlay" />
      </div>
    </main>
  );
}
