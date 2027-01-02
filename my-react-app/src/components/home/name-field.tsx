import Input from "../shared/input";
import type usePlayerName from "../../hooks/use-player-name";
import { t, translateMessage, type Language } from "../../lib/i18n";

export default function NameField({ language, player }: { language: Language; player: ReturnType<typeof usePlayerName> }) {
  return (
    <Input
      label={t(language, "yourName")}
      placeholder={t(language, "enterName")}
      value={player.name}
      onChange={(event) => player.change(event.target.value)}
      onBlur={player.touch}
      maxLength={20}
      error={player.error ? translateMessage(language, player.error) : undefined}
      autoComplete="nickname"
    />
  );
}
