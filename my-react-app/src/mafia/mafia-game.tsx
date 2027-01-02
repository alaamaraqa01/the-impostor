import "./mafia.css";
import { useEffect, useState } from "react";
import { DoorOpen, IdCard, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import ReactionBar from "../components/game/reaction-bar";
import ReactionFeed from "../components/game/reaction-feed";
import ErrorBanner from "../components/shared/error-banner";
import type { VoiceControls } from "../components/voice/voice-panel";
import { VOICE_HINTS, VOICE_STATUS } from "../components/voice/voice-status";
import type { LiveReaction } from "../hooks/use-reactions";
import type { Room } from "../hooks/use-room";
import type { VoiceRule } from "../hooks/use-voice";
import { t, type Language } from "../lib/i18n";
import { playSound } from "../lib/sound";
import { roleArt } from "./art/cast";
import Portrait from "./art/portrait";
import { isNight, voiceRule } from "./rules";
import Day from "./screens/day";
import type { MatchView } from "./screens/game-context";
import Lobby from "./screens/lobby";
import Night from "./screens/night";
import Outcome from "./screens/outcome";
import { Dialog, RoleDetails } from "./screens/parts";
import RoleReveal from "./screens/reveal";
import Victory from "./screens/victory";
import { roleName, speaker } from "./text";
import type { MafiaMatch } from "./types";
import useMafia from "./use-mafia";
import useWakeLock from "./use-wake-lock";

interface MafiaGameProps {
  room: Room;
  roomId: string;
  roomCode: string;
  userId: string;
  language: Language;
  soundEnabled: boolean;
  reactions: LiveReaction[];
  voice?: VoiceControls;
  restrictVoice: (rule: VoiceRule | null) => void;
  onToggleLanguage: () => void;
  onToggleSound: () => void;
  onReact: (emoji: string) => void;
}

const DAY_PHASES = ["discussion", "voting", "revote-talk", "revoting"];

function soundFor({ phase, event }: MafiaMatch) {
  if (phase === "night-close") return "night";
  if (phase === "results") return "results";
  if (phase === "night-result" || phase === "vote-result") return event?.userId ? "out" : "dawn";
  if (phase === "voting" || phase === "revoting") return "vote";
  return "phase";
}

export default function MafiaGame({
  room, roomId, roomCode, userId, language, soundEnabled, reactions, voice, restrictVoice, onToggleLanguage, onToggleSound, onReact,
}: MafiaGameProps) {
  const { state, offsetMs, busy, error, connected, actions } = useMafia(roomId, room.players);
  const [open, setOpen] = useState<"role" | "leave" | null>(null);
  const say = speaker(language);
  const match = state?.match ?? null;
  const me = state?.me ?? null;
  const running = match !== null && match.phase !== "results";
  useWakeLock(running);

  // A text that changes only when the rule does, so the microphone is not touched at every answer.
  const rule = JSON.stringify(state && voiceRule(match, me, state.players));
  useEffect(() => restrictVoice(JSON.parse(rule) as VoiceRule | null), [rule, restrictVoice]);
  useEffect(() => () => restrictVoice(null), [restrictVoice]);

  const moment = match && `${match.number}:${match.round}:${match.phase}`;
  const sound = match && soundFor(match);
  useEffect(() => {
    if (moment && sound) void playSound(sound);
    window.scrollTo({ top: 0 });
  }, [moment, sound]);

  if (!state) {
    return (
      <main className="mafia m-loading">
        <p role="status">{say(connected ? "loading" : "reconnecting")}</p>
        <ErrorBanner message={error} language={language} />
        {!connected && <button type="button" className="m-btn is-quiet" onClick={() => void room.leaveRoom()}>{say("leave")}</button>}
      </main>
    );
  }

  const isHost = state.hostId === userId;
  const canSpeak = voiceRule(match, me, state.players).canSpeak;
  const speakingIds = voice?.speakingIds ?? [];
  const mine = state.players.find((player) => player.id === userId);
  const nightTime = match !== null && isNight(match.phase);
  const playerOf = (id: string | null | undefined) => state.players.find((player) => player.id === id);
  const view: MatchView | null = match && me && {
    say, language, state, match, me, myId: userId, isHost, offsetMs, busy, speakingIds, actions,
    playerOf, nameOf: (id) => playerOf(id)?.name ?? "",
  };
  const living = state.players.filter((player) => player.alive).length;

  return (
    <main className={`mafia ${nightTime ? "is-night" : ""} ${match?.winner ? `is-won-${match.winner}` : ""}`}>
      <nav className="m-bar">
        <span className="m-code" dir="ltr">{roomCode}</span>
        {running && (
          <p className="m-counts"><span>{say("living")} <b>{living}</b></span><span>{say("out")} <b>{state.players.length - living}</b></span></p>
        )}
        <span className="m-tools">
          {running && match.phase !== "role-reveal" && (
            <button type="button" onClick={() => setOpen("role")} aria-label={say("myRole")} title={say("myRole")}><IdCard size={20} /></button>
          )}
          {voice && <MicButton voice={voice} language={language} canSpeak={canSpeak} labels={[say("micOn"), say("micOff"), say("micNight")]} />}
          <button type="button" onClick={onToggleSound} aria-label={t(language, soundEnabled ? "soundOn" : "soundOff")} title={t(language, soundEnabled ? "soundOn" : "soundOff")}>
            {soundEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
          <button type="button" onClick={onToggleLanguage} aria-label={t(language, "language")} title={t(language, "language")}><b lang={language === "ar" ? "en" : "ar"}>{language === "ar" ? "EN" : "ع"}</b></button>
          <button type="button" onClick={() => setOpen("leave")} aria-label={say("leave")} title={say("leave")}><DoorOpen size={20} /></button>
        </span>
      </nav>

      {!connected && <p role="status" className="m-notice">{say("reconnecting")}</p>}
      {connected && !state.hostOnline && !isHost && (
        <p className="m-notice">{say("hostGone")} <button type="button" className="m-link" disabled={busy} onClick={() => void actions.claimHost()}>{say("becomeHost")}</button></p>
      )}
      {voice?.needsAudioUnlock && <p className="m-notice"><button type="button" className="m-link" onClick={voice.onUnlockAudio}>{t(language, "voiceUnlock")}</button></p>}
      {!match && voice && VOICE_HINTS[voice.status] && <p className="m-notice is-soft">{t(language, VOICE_HINTS[voice.status]!)}</p>}
      <ErrorBanner message={error ?? room.error} language={language} />

      {view ? (
        <Screen key={moment} view={view} />
      ) : (
        <Lobby
          say={say} language={language} roomCode={roomCode} state={state} seats={room.players} myId={userId} busy={busy || room.loading}
          speakingIds={speakingIds} actions={actions}
          onToggleReady={() => { void playSound("ready"); void room.toggleReady(); }}
          onStart={() => { void playSound("start"); void actions.start(); }}
          onRemove={(id) => void room.removePlayer(id)}
          onSetCharacter={(id) => void room.setCharacter(id)}
        />
      )}

      {view && DAY_PHASES.includes(view.match.phase) && (
        <div className="m-page">
          {view.me.alive && <ReactionBar language={language} onReact={onReact} />}
          {isHost && state.players.some((player) => player.alive && !player.online && player.id !== userId) && (
            <p className="m-away">
              {state.players.filter((player) => player.alive && !player.online && player.id !== userId).map((player) => (
                <button key={player.id} type="button" className="m-link" onClick={() => void room.removePlayer(player.id)}>{say("remove", { name: player.name })} · {say("offline")}</button>
              ))}
            </p>
          )}
        </div>
      )}
      {!nightTime && <ReactionFeed reactions={reactions} players={room.players} />}

      {open === "role" && me && mine && (
        <Dialog label={say("myRole")} onClose={() => setOpen(null)}>
          <div className={`m-peek is-${me.role}`}>
            <Portrait art={roleArt(me.role, mine.characterId)} />
            <h2>{roleName(say, me.role)}</h2>
            <RoleDetails role={me.role} say={say} />
            <button type="button" className="m-btn" onClick={() => setOpen(null)}>{say("hide")}</button>
          </div>
        </Dialog>
      )}
      {open === "leave" && (
        <Dialog label={say("leave")} onClose={() => setOpen(null)}>
          <p className="m-lead">{say(isHost ? "leaveHost" : running && me?.alive ? "leaveMatch" : "leaveLobby")}</p>
          <div className="m-actions">
            <button type="button" className="m-btn is-quiet" onClick={() => setOpen(null)}>{say("stay")}</button>
            <button type="button" className="m-btn is-blood" onClick={() => void room.leaveRoom()}>{say("leave")}</button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function Screen({ view }: { view: MatchView }) {
  const { phase } = view.match;
  if (phase === "role-reveal") return <RoleReveal view={view} />;
  if (isNight(phase)) return <Night view={view} />;
  if (phase === "night-result" || phase === "vote-result") return <Outcome view={view} />;
  if (phase === "results") return <Victory view={view} />;
  return <Day view={view} />;
}

interface MicProps { voice: VoiceControls; language: Language; canSpeak: boolean; labels: [on: string, off: string, closed: string] }

function MicButton({ voice, language, canSpeak, labels }: MicProps) {
  const { status, muted } = voice;
  if (status === "connected") {
    const label = !canSpeak ? labels[2] : muted ? labels[1] : labels[0];
    return (
      <button type="button" className={canSpeak && !muted ? "is-live" : "is-muted"} disabled={!canSpeak} onClick={voice.onToggleMute} aria-label={label} title={label}>
        {canSpeak && !muted ? <Mic size={20} /> : <MicOff size={20} />}
      </button>
    );
  }
  const label = t(language, status === "unavailable" ? "voiceUnavailable" : VOICE_STATUS[status].label);
  const canRetry = status === "failed" || status === "permission-denied" || status === "no-device";
  return <button type="button" className="is-muted" disabled={!canRetry} onClick={voice.onRetry} aria-label={label} title={label}><MicOff size={20} /></button>;
}
