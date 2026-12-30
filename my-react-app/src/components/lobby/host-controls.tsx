import { useState } from "react";
import Button from "../shared/button";
import { t, type Language } from "../../lib/i18n";

interface HostControlsProps {
  language: Language;
  hint: string;
  loading: boolean;
  canStart: boolean;
  onStart: () => void;
  onCancelRoom: () => void;
}

export default function HostControls({
  language,
  hint,
  loading,
  canStart,
  onStart,
  onCancelRoom,
}: HostControlsProps) {
  const [confirmCancel, setConfirmCancel] = useState(false);

  return (
    <div className="space-y-3">
      <Button fullWidth onClick={onStart} disabled={loading || !canStart}>
        {t(language, loading ? "wait" : "startGame")}
      </Button>
      <p className="text-center text-sm text-[var(--muted)]">{hint}</p>
      {confirmCancel ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="danger" onClick={onCancelRoom}>
            {t(language, "confirmCancelRoom")}
          </Button>
          <Button variant="outline" onClick={() => setConfirmCancel(false)}>
            {t(language, "keepRoom")}
          </Button>
        </div>
      ) : (
        <Button fullWidth variant="outline" onClick={() => setConfirmCancel(true)}>
          {t(language, "cancelRoom")}
        </Button>
      )}
    </div>
  );
}
