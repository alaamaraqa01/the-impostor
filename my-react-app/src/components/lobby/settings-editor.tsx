import { useState } from "react";
import Button from "../shared/button";
import SettingsFields from "../shared/settings-fields";
import { t, type Language } from "../../lib/i18n";
import type { SessionSettings } from "../../types/session";

interface SettingsEditorProps {
  language: Language;
  settings: SessionSettings;
  playerCount: number;
  loading: boolean;
  onSave: (settings: SessionSettings) => Promise<boolean>;
  onClose: () => void;
}

export default function SettingsEditor({
  language,
  settings,
  playerCount,
  loading,
  onSave,
  onClose,
}: SettingsEditorProps) {
  const [draft, setDraft] = useState(settings);

  return (
    <section className="phase-enter mb-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SettingsFields
          language={language}
          settings={draft}
          minPlayers={playerCount}
          onChange={(values) => setDraft((current) => ({ ...current, ...values }))}
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          disabled={loading}
          onClick={() => void onSave(draft).then((saved) => saved && onClose())}
        >
          {loading ? t(language, "saving") : t(language, "save")}
        </Button>
        <Button variant="outline" onClick={onClose}>
          {t(language, "cancel")}
        </Button>
      </div>
    </section>
  );
}
