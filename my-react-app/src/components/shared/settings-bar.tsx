import { Volume2, VolumeX } from "lucide-react";
import Button from "./button";
import type { Language } from "../../lib/i18n";
import { t } from "../../lib/i18n";

interface SettingsBarProps {
  language: Language;
  soundEnabled: boolean;
  onToggleLanguage: () => void;
  onToggleSound: () => void;
}

export default function SettingsBar({
  language,
  soundEnabled,
  onToggleLanguage,
  onToggleSound,
}: SettingsBarProps) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="outline" className="compact" onClick={onToggleSound}>
        {soundEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
        <span className="sr-only sm:not-sr-only">{t(language, soundEnabled ? "soundOn" : "soundOff")}</span>
      </Button>
      <Button variant="outline" className="compact" onClick={onToggleLanguage}>
        {t(language, "language")}
      </Button>
    </div>
  );
}
