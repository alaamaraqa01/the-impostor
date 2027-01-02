import { lazy, Suspense } from "react";
import ErrorBanner from "../components/shared/error-banner";
import Person from "../components/shared/person";
import SettingsBar from "../components/shared/settings-bar";
import { t, type Language } from "../lib/i18n";

const MafiaLineUp = lazy(() => import("../mafia/screens/line-up"));

export type Game = "mafia" | "impostor";

interface StartPageProps {
  language: Language;
  soundEnabled: boolean;
  error: string | null;
  onToggleLanguage: () => void;
  onToggleSound: () => void;
  onChoose: (game: Game) => void;
}

/** The first thing everybody sees: which of the two games? */
export default function StartPage({ language, soundEnabled, error, onToggleLanguage, onToggleSound, onChoose }: StartPageProps) {
  return (
    <main className="app-shell start-page">
      <SettingsBar
        language={language}
        soundEnabled={soundEnabled}
        onToggleLanguage={onToggleLanguage}
        onToggleSound={onToggleSound}
      />
      <h1>{t(language, "chooseGame")}</h1>
      <ErrorBanner message={error} language={language} />
      <div className="start-games">
        <button type="button" className="start-card is-mafia-game" onClick={() => onChoose("mafia")}>
          <span className="start-art">
            <Suspense fallback={null}><MafiaLineUp /></Suspense>
          </span>
          <strong>{t(language, "mafia")}</strong>
          <span>{t(language, "mafiaCard")}</span>
          <small>{t(language, "mafiaFacts")}</small>
        </button>
        <button type="button" className="start-card is-impostor-game" onClick={() => onChoose("impostor")}>
          <span className="start-art" aria-hidden="true">
            <Person characterId="lantern" />
            <Person characterId="dagger" pose="asked" />
            <Person characterId="key" />
          </span>
          <strong>{t(language, "title")}</strong>
          <span>{t(language, "impostorCard")}</span>
          <small>{t(language, "impostorFacts")}</small>
        </button>
      </div>
    </main>
  );
}
