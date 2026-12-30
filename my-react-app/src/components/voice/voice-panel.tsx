import { useEffect, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import Button from "../shared/button";
import Avatar from "../shared/avatar";
import type { Player } from "../../types/player";
import type { VoiceStatus } from "../../hooks/use-voice";
import { t, type Language, type TranslationKey } from "../../lib/i18n";

export interface VoiceControls {
  status: VoiceStatus;
  muted: boolean;
  speakingIds: string[];
  connectedIds: string[];
  micEnabledIds: string[];
  needsAudioUnlock: boolean;
  getAudioLevel: (playerId: string) => number;
  onToggleMute: () => void;
  onRetry: () => void;
  onUnlockAudio: () => void;
}

interface VoicePanelProps {
  language: Language;
  players: Player[];
  viewerId: string | null;
  controls: VoiceControls;
}

const STATUS: Record<VoiceStatus, { label: TranslationKey; tone: string }> = {
  idle: { label: "voiceIdle", tone: "is-wait" },
  unavailable: { label: "voiceIdle", tone: "is-wait" },
  connecting: { label: "voiceConnecting", tone: "is-wait" },
  connected: { label: "voiceConnected", tone: "is-live" },
  reconnecting: { label: "voiceReconnecting", tone: "is-wait" },
  failed: { label: "voiceFailed", tone: "is-bad" },
  "permission-denied": { label: "voiceListening", tone: "is-wait" },
  "no-device": { label: "voiceListening", tone: "is-wait" },
};

const HINTS: Partial<Record<VoiceStatus, TranslationKey>> = {
  unavailable: "voiceUnavailable",
  "permission-denied": "voiceDeniedHint",
  "no-device": "voiceNoDeviceHint",
};

export default function VoicePanel({ language, players, viewerId, controls }: VoicePanelProps) {
  const { status, muted, speakingIds, connectedIds, micEnabledIds } = controls;
  const listening = status === "permission-denied" || status === "no-device";
  const inCall = status === "connected" || status === "reconnecting" || listening;
  const hint = HINTS[status];

  return (
    <section className="panel p-5" aria-label={t(language, "groupVoice")}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-[var(--text)]">{t(language, "groupVoice")}</h2>
            <span role="status" className={`voice-status ${STATUS[status].tone}`}>
              {t(language, STATUS[status].label)}
            </span>
          </div>
          {hint && <p className="mt-2 text-sm text-[var(--muted)]">{t(language, hint)}</p>}
          {controls.needsAudioUnlock && (
            <Button className="mt-3" onClick={controls.onUnlockAudio}>
              <Volume2 size={18} />
              {t(language, "voiceUnlock")}
            </Button>
          )}
        </div>

        {(status === "failed" || listening) && (
          <Button variant="outline" onClick={controls.onRetry}>
            {t(language, status === "permission-denied" ? "voiceAllow" : "voiceRetry")}
          </Button>
        )}
        {status === "connected" && (
          <button
            type="button"
            className={`mic-orb ${muted ? "is-muted" : "is-live"}`}
            onClick={controls.onToggleMute}
            aria-label={t(language, muted ? "unmute" : "mute")}
          >
            {muted ? <MicOff size={26} /> : <Mic size={26} />}
          </button>
        )}
      </div>

      {inCall && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {players.map((player) => {
            const speaking = speakingIds.includes(player.id);
            const connected = connectedIds.includes(player.id);
            const micOn = micEnabledIds.includes(player.id);
            return (
              <li
                key={player.id}
                className={`player-tile flex items-center gap-3 rounded-2xl border border-white/5 bg-[var(--bg-elevated)] px-3 py-2 ${
                  speaking ? "is-speaking" : ""
                }`}
              >
                <Avatar
                  name={player.name}
                  characterId={player.characterId}
                  speaking={speaking}
                  muted={!micOn}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--text)]">
                    {player.name}
                    {player.id === viewerId ? ` · ${t(language, "you")}` : ""}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {t(language, !connected ? "voiceAbsent" : speaking ? "speaking" : micOn ? "micOn" : "muted")}
                  </p>
                </div>
                {speaking && <LevelBars playerId={player.id} getAudioLevel={controls.getAudioLevel} />}
                {!connected && <PhoneOff size={14} className="text-[var(--muted)]" aria-hidden="true" />}
                {connected && !micOn && <MicOff size={14} className="text-[var(--muted)]" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Reads the level here, so a moving meter does not redraw the whole game six times a second. */
function LevelBars({
  playerId,
  getAudioLevel,
}: {
  playerId: string;
  getAudioLevel: VoiceControls["getAudioLevel"];
}) {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setLevel(getAudioLevel(playerId)), 160);
    return () => window.clearInterval(timer);
  }, [getAudioLevel, playerId]);

  return (
    <span className="level-bars" aria-hidden="true">
      <span style={{ height: `${8 + level * 10}px` }} />
      <span style={{ height: `${12 + level * 12}px` }} />
      <span style={{ height: `${6 + level * 8}px` }} />
    </span>
  );
}
