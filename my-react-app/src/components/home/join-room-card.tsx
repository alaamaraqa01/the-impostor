import { LogIn } from "lucide-react";
import { useState } from "react";
import Input from "../shared/input";
import Button from "../shared/button";
import type { Language } from "../../lib/i18n";
import { t, translateMessage } from "../../lib/i18n";
import { roomCodeError } from "../../lib/validation";

interface JoinRoomCardProps {
  language: Language;
  initialCode?: string;
  disabled?: boolean;
  onNeedName?: () => void;
  onJoinRoom: (roomCode: string) => void;
}

export default function JoinRoomCard({
  language,
  initialCode = "",
  disabled = false,
  onNeedName,
  onJoinRoom,
}: JoinRoomCardProps) {
  const [roomCode, setRoomCode] = useState(initialCode);
  const [touched, setTouched] = useState(false);
  const codeError = roomCodeError(roomCode);

  const handleSubmit = () => {
    setTouched(true);
    if (disabled) {
      onNeedName?.();
      return;
    }
    if (codeError) return;
    onJoinRoom(roomCode.trim().toUpperCase());
  };

  return (
    <form
      className="panel p-6"
      onSubmit={(event) => {
        event.preventDefault();
        handleSubmit();
      }}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--teal)]/15 text-[var(--teal)]">
        <LogIn size={24} />
      </div>

      <h2 className="mb-2 text-xl font-bold text-[var(--text)]">{t(language, "joinRoom")}</h2>
      <p className="mb-6 text-sm text-[var(--muted)]">{t(language, "joinRoomHint")}</p>

      <div className="space-y-4">
        <Input
          value={roomCode}
          onChange={(event) =>
            setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))
          }
          onBlur={() => setTouched(true)}
          placeholder="ABC123"
          aria-label={t(language, "roomCode")}
          maxLength={6}
          error={touched && codeError ? translateMessage(language, codeError) : undefined}
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
        />

        <Button
          fullWidth
          type="submit"
          disabled={disabled || Boolean(codeError)}
        >
          {t(language, "joinRoom")}
        </Button>
      </div>
    </form>
  );
}
