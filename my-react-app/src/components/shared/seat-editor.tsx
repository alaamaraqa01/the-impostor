import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Trash2, type LucideIcon } from "lucide-react";
import Avatar from "./avatar";
import Button from "./button";
import Input from "./input";
import { t, type Language } from "../../lib/i18n";
import { hasDuplicateNames, isValidPlayerName, normalizeName } from "../../lib/validation";

export interface Seat {
  id: string;
  name: string;
  isHost: boolean;
  characterId?: string;
}

interface SeatEditorProps {
  language: Language;
  seats: Seat[];
  maxPlayers: number;
  loading?: boolean;
  /** Before the room exists, the host's own name comes from the first page and stays on top. */
  lockHost?: boolean;
  onAdd: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
  onReorder: (ids: string[]) => void;
}

/** The Pass & Play seats: everyone who shares this device, in the order it goes round. */
export default function SeatEditor({
  language,
  seats,
  maxPlayers,
  loading = false,
  lockHost = false,
  onAdd,
  onRename,
  onRemove,
  onReorder,
}: SeatEditorProps) {
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  const isFree = (name: string, exceptId?: string) =>
    isValidPlayerName(name) &&
    !hasDuplicateNames([...seats.filter((seat) => seat.id !== exceptId).map((seat) => seat.name), name]);
  const canAdd = !loading && seats.length < maxPlayers && isFree(newName);

  const add = () => {
    if (!canAdd) return;
    onAdd(normalizeName(newName));
    setNewName("");
  };

  const saveName = () => {
    if (!editing || !isFree(editing.name, editing.id)) return;
    onRename(editing.id, normalizeName(editing.name));
    setEditing(null);
  };

  const swap = (from: number, to: number) => {
    const ids = seats.map((seat) => seat.id);
    [ids[from], ids[to]] = [ids[to], ids[from]];
    onReorder(ids);
  };

  return (
    <>
      <ul className="space-y-2">
        {seats.map((seat, index) => (
          <li key={seat.id} className="player-row">
            {seat.characterId && <Avatar name={seat.name} characterId={seat.characterId} size="sm" />}
            {editing?.id === seat.id ? (
              <Input
                aria-label={t(language, "playerName")}
                value={editing.name}
                onChange={(event) => setEditing({ id: seat.id, name: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") saveName();
                }}
                maxLength={20}
              />
            ) : (
              <p className="min-w-0 flex-1 truncate font-semibold text-[var(--text)]">
                {seat.name}
                {seat.isHost ? ` · ${t(language, "host")}` : ""}
              </p>
            )}
            {!(lockHost && seat.isHost) && (
              <>
                <IconButton
                  icon={ArrowUp}
                  label={t(language, "up")}
                  disabled={index === (lockHost ? 1 : 0)}
                  onClick={() => swap(index, index - 1)}
                />
                <IconButton
                  icon={ArrowDown}
                  label={t(language, "down")}
                  disabled={index === seats.length - 1}
                  onClick={() => swap(index, index + 1)}
                />
                {editing?.id === seat.id ? (
                  <IconButton icon={Check} label={t(language, "save")} variant="primary" onClick={saveName} />
                ) : (
                  <IconButton
                    icon={Pencil}
                    label={t(language, "edit")}
                    onClick={() => setEditing({ id: seat.id, name: seat.name })}
                  />
                )}
                {!seat.isHost && (
                  <IconButton icon={Trash2} label={t(language, "remove")} onClick={() => onRemove(seat.id)} />
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <Input
        label={t(language, "playerName")}
        value={newName}
        onChange={(event) => setNewName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") add();
        }}
        maxLength={20}
      />
      <Button fullWidth disabled={!canAdd} onClick={add}>
        {t(language, "addPlayer")}
      </Button>
    </>
  );
}

interface IconButtonProps {
  icon: LucideIcon;
  label: string;
  variant?: "primary" | "outline";
  disabled?: boolean;
  onClick: () => void;
}

function IconButton({ icon: Icon, label, variant = "outline", disabled, onClick }: IconButtonProps) {
  return (
    <Button className="icon-button" variant={variant} disabled={disabled} onClick={onClick}>
      <Icon size={18} />
      <span className="sr-only">{label}</span>
    </Button>
  );
}
