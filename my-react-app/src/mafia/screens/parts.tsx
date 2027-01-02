import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Crown, Moon, WifiOff } from "lucide-react";
import { roleArt, townArt } from "../art/cast";
import Portrait from "../art/portrait";
import { roleName, type Say } from "../text";
import type { MafiaPlayer, Role } from "../types";

interface PlayerCardProps {
  player: MafiaPlayer;
  say: Say;
  isMe?: boolean;
  isHost?: boolean;
  /** Show the role portrait. Only for a role the whole screen may see. */
  showRole?: boolean;
  speaking?: boolean;
  selected?: boolean;
  /** Set when this player cannot be chosen. A text says why. */
  blocked?: string | boolean | null;
  note?: ReactNode;
  badge?: ReactNode;
  order?: number;
  onSelect?: () => void;
  disabled?: boolean;
}

export function PlayerCard({
  player, say, isMe, isHost, showRole, speaking, selected, blocked, note, badge, order = 0, onSelect, disabled,
}: PlayerCardProps) {
  const role = showRole ? player.role : null;
  const classes = [
    "m-card",
    role && `is-${role}`,
    !player.alive && "is-out",
    selected && "is-selected",
    speaking && "is-speaking",
    blocked && "is-blocked",
    onSelect && "is-choice",
  ].filter(Boolean).join(" ");

  const content = (
    <>
      <span className="m-card-art">
        <Portrait art={role ? roleArt(role, player.characterId) : townArt(player.characterId)} />
        <span className="m-card-marks">
          {isHost && <span className="m-mark" title={say("host")}><Crown size={13} aria-label={say("host")} /></span>}
          {!player.online && <span className="m-mark is-bad" title={say("offline")}><WifiOff size={13} aria-label={say("offline")} /></span>}
        </span>
        {badge && <span className="m-card-badge">{badge}</span>}
        {selected && <span className="m-card-check"><Check size={18} strokeWidth={3} aria-hidden="true" /></span>}
      </span>
      <span className="m-card-name" dir="auto">{player.name}</span>
      <span className="m-card-note">{(typeof blocked === "string" && blocked) || (note ?? (role ? roleName(say, role) : isMe ? say("you") : "\u00a0"))}</span>
    </>
  );
  const style = { "--i": order } as CSSProperties;

  return onSelect ? (
    <button type="button" className={classes} style={style} aria-pressed={Boolean(selected)} disabled={disabled || Boolean(blocked)} onClick={onSelect}>
      {content}
    </button>
  ) : (
    <div className={classes} style={style}>{content}</div>
  );
}

export function CardGrid({ count, children }: { count: number; children: ReactNode }) {
  return <div className={`m-grid ${count > 12 ? "is-crowd" : count <= 5 ? "is-few" : ""}`}>{children}</div>;
}

interface CountdownProps { startedAt: string; endsAt: string | null; offsetMs: number; large?: boolean }

/** Counts by the server's clock, and redraws only itself. */
export function Countdown({ startedAt, endsAt, offsetMs, large }: CountdownProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  if (!endsAt) return null;

  const end = Date.parse(endsAt);
  const leftMs = Math.max(0, end - now - offsetMs);
  const left = Math.ceil(leftMs / 1000);
  const share = Math.min(1, leftMs / Math.max(1, end - Date.parse(startedAt)));
  const text = left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : String(left);
  return (
    <div className={`m-clock ${large ? "is-large" : ""} ${left <= 5 ? "is-urgent" : ""}`} role="timer" aria-label={text} dir="ltr">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" />
        <circle cx="32" cy="32" r="28" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - share} className="m-clock-hand" />
      </svg>
      <span>{text}</span>
    </div>
  );
}

export function Heading({ kicker, title, children }: { kicker?: string; title: string; children?: ReactNode }) {
  return (
    <header className="m-heading">
      {kicker && <p className="m-kicker">{kicker}</p>}
      <h1 role="status">{title}</h1>
      {children && <p className="m-lead">{children}</p>}
    </header>
  );
}

/** A modal window of the browser itself: it traps the focus, and Escape closes it. */
export function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="m-dialog"
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div>{children}</div>
    </dialog>
  );
}

export function RoleDetails({ role, say }: { role: Role; say: Say }) {
  return (
    <div className="m-role-details">
      <p>{say(`about_${role}`)}</p>
      <dl>
        <div><dt>{say("ability")}</dt><dd>{say(`ability_${role}`)}</dd></div>
        <div><dt>{say("goal")}</dt><dd>{say(role === "mafia" ? "goal_mafia" : "goal_citizens")}</dd></div>
      </dl>
    </div>
  );
}

/** The sky of a night: a moon and slow stars. */
export function NightSky() {
  return (
    <div className="m-sky" aria-hidden="true">
      <i className="m-moon"><Moon size={92} strokeWidth={0.8} /></i>
      {Array.from({ length: 26 }, (_, i) => (
        <i key={i} className="m-star" style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 78}%`, animationDelay: `${(i % 7) * 0.5}s` }} />
      ))}
    </div>
  );
}
