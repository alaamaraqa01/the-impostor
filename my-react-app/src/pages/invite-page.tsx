import Button from "../components/shared/button";
import ErrorBanner from "../components/shared/error-banner";
import SettingsBar from "../components/shared/settings-bar";
import NameField from "../components/home/name-field";
import usePlayerName from "../hooks/use-player-name";
import { t, type Language } from "../lib/i18n";

interface InvitePageProps {
  roomCode: string;
  language: Language;
  soundEnabled: boolean;
  loading: boolean;
  error: string | null;
  onToggleLanguage: () => void;
  onToggleSound: () => void;
  onJoin: (name: string) => void;
  onChooseGame: () => void;
}

/** For somebody who followed a room's link: a name and one button. The room knows which game it plays. */
export default function InvitePage({
  roomCode, language, soundEnabled, loading, error, onToggleLanguage, onToggleSound, onJoin, onChooseGame,
}: InvitePageProps) {
  const player = usePlayerName();
  return (
    <main className="app-shell flex min-h-screen w-full flex-col">
      <SettingsBar
        language={language}
        soundEnabled={soundEnabled}
        onToggleLanguage={onToggleLanguage}
        onToggleSound={onToggleSound}
      />
      <form
        className="panel m-auto w-full max-w-md space-y-6 p-6 sm:p-8"
        onSubmit={(event) => {
          event.preventDefault();
          player.touch();
          if (player.isValid && !loading) onJoin(player.name.trim());
        }}
      >
        <div>
          <h1 className="text-3xl font-black text-[var(--text)]">{t(language, "inviteTitle")}</h1>
          <p className="mt-2 text-[var(--muted)]">{t(language, "inviteText")}</p>
          <p className="mt-4 text-sm text-[var(--muted)]">
            {t(language, "roomCode")} <b className="text-[var(--gold-soft)]" dir="ltr">{roomCode}</b>
          </p>
        </div>
        <NameField language={language} player={player} />
        <Button fullWidth type="submit" disabled={loading}>{t(language, loading ? "joining" : "joinRoom")}</Button>
        <ErrorBanner message={error} language={language} />
        {/* Only a link that no longer works needs another way on. */}
        {error && <Button fullWidth variant="outline" onClick={onChooseGame}>{t(language, "changeGame")}</Button>}
      </form>
    </main>
  );
}
