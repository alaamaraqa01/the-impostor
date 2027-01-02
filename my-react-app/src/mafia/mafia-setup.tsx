import "./mafia.css";
import { useState, type ReactNode } from "react";
import ErrorBanner from "../components/shared/error-banner";
import type { Language } from "../lib/i18n";
import { DEFAULT_SETTINGS, settingsProblem } from "./rules";
import { Heading } from "./screens/parts";
import SettingsForm from "./screens/settings-form";
import { speaker } from "./text";
import type { MafiaSettings } from "./types";

interface SetupProps {
  settingsBar: ReactNode;
  language: Language;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onCreate: (settings: MafiaSettings) => void;
}

/** The host's choices before the room opens. */
export default function MafiaSetup({ settingsBar, language, loading, error, onBack, onCreate }: SetupProps) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const say = speaker(language);
  return (
    <main className="mafia">
      <div className="m-page m-setup">
        {settingsBar}
        <Heading kicker={say("name")} title={say("setupTitle")}>{say("setupHint")}</Heading>
        <section className="m-panel">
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
