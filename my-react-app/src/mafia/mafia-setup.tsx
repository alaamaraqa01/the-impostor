import "./mafia.css";
import { useState } from "react";
import ErrorBanner from "../components/shared/error-banner";
import type { Language } from "../lib/i18n";
import { DEFAULT_SETTINGS, settingsProblem } from "./rules";
import LineUp from "./screens/line-up";
import SettingsForm from "./screens/settings-form";
import { speaker } from "./text";
import type { MafiaSettings } from "./types";

interface SetupProps {
  language: Language;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onCreate: (settings: MafiaSettings) => void;
}

/** What Mafia is, and the host's choices before the room opens. */
export default function MafiaSetup({ language, loading, error, onBack, onCreate }: SetupProps) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const say = speaker(language);
  return (
    <main className="mafia">
      <div className="m-landing">
        <LineUp />
        <div className="m-landing-text">
          <h1>{say("name")}</h1>
          <p className="m-tagline">{say("tagline")}</p>
          <p>{say("intro")}</p>
        </div>
      </div>
      <div className="m-page">
        <section className="m-panel">
          <h2>{say("setupTitle")}</h2>
          <p className="m-dim">{say("setupHint")}</p>
          <SettingsForm say={say} value={settings} onChange={setSettings} />
        </section>
        <ErrorBanner message={error} language={language} />
      </div>
      <div className="m-dock">
        <button type="button" className="m-btn is-quiet" disabled={loading} onClick={onBack}>{say("back")}</button>
        <button type="button" className="m-btn" disabled={loading || settingsProblem(settings) !== null} onClick={() => onCreate(settings)}>
          {say(loading ? "creating" : "createRoom")}
        </button>
      </div>
    </main>
  );
}
