import { lazy, Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import Button from "../components/shared/button";
import NameField from "../components/home/name-field";
import JoinRoomCard from "../components/home/join-room-card";
import CreateRoomCard from "../components/home/create-room-card";
import SettingsBar from "../components/shared/settings-bar";
import ErrorBanner from "../components/shared/error-banner";
import type { Language } from "../lib/i18n";
import { t } from "../lib/i18n";
import HelpPanel from "../components/game/help-panel";
import usePlayerName from "../hooks/use-player-name";
import type { Game } from "./start-page";

const MafiaLanding = lazy(() => import("../mafia/screens/landing"));

interface HomePageProps {
  game: Game;
  language: Language;
  soundEnabled: boolean;
  loading?: boolean;
  error?: string | null;
  onToggleLanguage: () => void;
  onToggleSound: () => void;
  onStartSetup: (name: string) => void;
  onChangeGame: () => void;
  onJoinRoom: (code: string, name: string) => void;
}

/** The way into one game: a name, then a new room or a code. */
export default function HomePage({
  game,
  language,
  soundEnabled,
  loading = false,
  error = null,
  onToggleLanguage,
  onToggleSound,
  onStartSetup,
  onChangeGame,
  onJoinRoom,
}: HomePageProps) {
  const player = usePlayerName();
  const isNameValid = player.isValid;

  return (
    <main className={game === "mafia" ? "mafia" : ""}>
      <div className="app-shell flex min-h-screen w-full flex-col justify-center">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" className="compact" onClick={onChangeGame}>
            <ArrowLeft size={18} className="rtl:-scale-x-100" aria-hidden="true" />
            {t(language, "changeGame")}
          </Button>
          <SettingsBar
            language={language}
            soundEnabled={soundEnabled}
            onToggleLanguage={onToggleLanguage}
            onToggleSound={onToggleSound}
          />
        </div>
        {game === "mafia" ? (
          <Suspense fallback={<div className="min-h-80" />}>
            <MafiaLanding language={language} />
          </Suspense>
        ) : (
          <div className="mb-10 mt-6">
            <h1 className="hero-title text-5xl font-black tracking-tight sm:text-6xl">
              {t(language, "title")}
            </h1>
            <p className="mt-4 max-w-3xl text-lg text-[var(--muted)]">{t(language, "tagline")}</p>
          </div>
        )}

        <div className="mb-8 w-full">
          <NameField language={language} player={player} />
        </div>

        <div className="grid w-full gap-6 md:grid-cols-2">
          <CreateRoomCard
            language={language}
            onCreateRoom={() => onStartSetup(player.name.trim())}
            loading={!isNameValid || loading}
          />
          <JoinRoomCard
            language={language}
            disabled={!isNameValid || loading}
            onNeedName={player.touch}
            onJoinRoom={(code) => onJoinRoom(code, player.name.trim())}
          />
        </div>

        {!isNameValid && (
          <p className="mt-5 text-sm text-[var(--muted)]">{t(language, "nameHint")}</p>
        )}
        {loading && (
          <p role="status" className="mt-4 text-center text-sm text-[var(--gold-soft)]">
            {t(language, "joining")}
          </p>
        )}
        <ErrorBanner message={error} language={language} />
        {game === "impostor" && (
          <div className="mt-8">
            <HelpPanel language={language} label="howToPlay" />
          </div>
        )}
      </div>
    </main>
  );
}
