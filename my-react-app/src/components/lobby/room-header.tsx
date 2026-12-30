import { Copy, DoorOpen } from "lucide-react";
import { useState } from "react";
import Button from "../shared/button";
import type { Language } from "../../lib/i18n";
import { t } from "../../lib/i18n";
import { copyText } from "../../lib/share";

interface RoomHeaderProps {
  roomCode: string;
  language: Language;
  isHost: boolean;
  onLeave: () => void;
}

export default function RoomHeader({
  roomCode,
  language,
  isHost,
  onLeave,
}: RoomHeaderProps) {
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyRoomCode = async () => {
    if (!(await copyText(roomCode))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 sm:gap-4">
      <div>
        <p className="text-sm text-[var(--muted)]">{t(language, "roomCode")}</p>
        <button
          type="button"
          onClick={() => void copyRoomCode()}
          dir="ltr"
          aria-label={`${t(language, "copyCode")} ${roomCode}`}
          className="mt-1 flex items-center gap-2 text-xl font-black sm:text-2xl tracking-[0.22em] text-[var(--text)] transition hover:text-[var(--gold-soft)]"
        >
          {roomCode}
          <Copy size={16} className="text-[var(--gold)]" />
        </button>
        {copied && <p className="text-xs text-[var(--gold-soft)]">{t(language, "copied")}</p>}
      </div>
      {confirming ? (
        <div role="alertdialog" aria-label={t(language, "leave")} className="text-end">
          <p className="mb-2 text-sm text-[var(--gold-soft)]">
            {t(language, isHost ? "leaveHostWarning" : "leaveWarning")}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="danger" onClick={onLeave}>
              {t(language, "leave")}
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              {t(language, "stay")}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" className="compact" onClick={() => setConfirming(true)}>
          <DoorOpen size={20} />
          <span className="sr-only sm:not-sr-only">{t(language, "leave")}</span>
        </Button>
      )}
    </div>
  );
}
