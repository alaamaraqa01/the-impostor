import Stepper from "./stepper";
import { t, type Language } from "../../lib/i18n";
import { MAX_PLAYERS, maxImpostorsFor } from "../../lib/validation";
import type { SessionSettings } from "../../types/session";

export type EditableSettings = Pick<
  SessionSettings,
  "gameMode" | "maxPlayers" | "impostorCount" | "gamesCount" | "discussionSeconds" | "votingSeconds"
>;

interface SettingsFieldsProps {
  language: Language;
  settings: EditableSettings;
  minPlayers?: number;
  showHints?: boolean;
  onChange: (values: Partial<EditableSettings>) => void;
}

/** The match settings, shown while creating a room and again when the host edits it. */
export default function SettingsFields({
  language,
  settings,
  minPlayers = 3,
  showHints = false,
  onChange,
}: SettingsFieldsProps) {
  const { gameMode, maxPlayers, impostorCount, gamesCount, discussionSeconds, votingSeconds } = settings;

  return (
    <>
      <Stepper
        title={t(language, "capacity")}
        hint={showHints ? t(language, "capacityHint") : undefined}
        value={maxPlayers}
        min={Math.max(3, minPlayers)}
        max={MAX_PLAYERS}
        onChange={(next) =>
          onChange({ maxPlayers: next, impostorCount: Math.min(impostorCount, maxImpostorsFor(next)) })
        }
      />
      <Stepper
        title={t(language, "impostors")}
        hint={showHints ? t(language, "impostorsHint") : undefined}
        value={impostorCount}
        min={1}
        max={maxImpostorsFor(maxPlayers)}
        onChange={(next) => onChange({ impostorCount: next })}
      />
      <Stepper
        title={t(language, "games")}
        hint={showHints ? t(language, "gamesHint") : undefined}
        value={gamesCount}
        min={1}
        max={10}
        onChange={(next) => onChange({ gamesCount: next })}
      />
      {/* Pass & Play has no timers: the device travels round the table and people tap when they are done. */}
      {gameMode !== "pass_play" && (
        <>
          <Stepper
            title={t(language, "discussionTimer")}
            value={discussionSeconds}
            min={30}
            max={600}
            step={15}
            suffix="s"
            onChange={(next) => onChange({ discussionSeconds: next })}
          />
          <Stepper
            title={t(language, "votingTimer")}
            value={votingSeconds}
            min={15}
            max={180}
            step={5}
            suffix="s"
            onChange={(next) => onChange({ votingSeconds: next })}
          />
        </>
      )}
    </>
  );
}
