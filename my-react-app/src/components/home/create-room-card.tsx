import { Users } from "lucide-react";
import Button from "../shared/button";
import type { Language } from "../../lib/i18n";
import { t } from "../../lib/i18n";

interface CreateRoomCardProps {
  language: Language;
  onCreateRoom: () => void;
  loading?: boolean;
}

export default function CreateRoomCard({
  language,
  onCreateRoom,
  loading = false,
}: CreateRoomCardProps) {
  return (
    <div className="panel flex flex-col p-6">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--gold)]/15 text-[var(--gold-soft)]">
        <Users size={24} />
      </div>

      <h2 className="mb-2 text-xl font-bold text-[var(--text)]">
        {t(language, "createRoom")}
      </h2>
      <p className="mb-6 flex-1 text-sm text-[var(--muted)]">{t(language, "createRoomHint")}</p>

      <Button fullWidth onClick={onCreateRoom} disabled={loading}>
        {t(language, "createRoom")}
      </Button>
    </div>
  );
}
