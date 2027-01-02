import { useCallback, useEffect, useRef, useState } from "react";
import type { RemoteParticipant, RemoteTrack, RemoteTrackPublication, Room } from "livekit-client";
import { supabase } from "../lib/supabase";
import { unlockAudio } from "../lib/sound";

export type VoiceStatus =
  | "idle"
  | "unavailable"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "failed"
  | "permission-denied"
  | "no-device";

/** Who may be heard. Without a rule everybody hears everybody. */
export interface VoiceRule {
  canSpeak: boolean;
  audibleIds: string[];
}

interface UseVoiceOptions {
  enabled: boolean;
  roomId: string | null;
}

const MICROPHONE_OPTIONS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

type MicrophoneResult = "granted" | "permission-denied" | "no-device";

async function requestMicrophone(): Promise<MicrophoneResult> {
  // Browsers hide the microphone on plain http addresses other than localhost.
  if (!navigator.mediaDevices?.getUserMedia) return "no-device";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: MICROPHONE_OPTIONS });
    stream.getTracks().forEach((track) => track.stop());
    return "granted";
  } catch (error) {
    return error instanceof DOMException && error.name === "NotAllowedError"
      ? "permission-denied"
      : "no-device";
  }
}

/** `pnpm dev` hands out voice tokens itself. A published site asks the Supabase function. */
const TOKEN_URL =
  import.meta.env.VITE_LIVEKIT_TOKEN_URL ||
  (import.meta.env.DEV
    ? "/api/livekit-token"
    : `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/livekit-token`);

/** Returns null when this deployment has no voice server. */
async function fetchVoiceToken(roomId: string) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sign in before joining voice chat");

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ roomId }),
  });

  // 404: the function is not deployed. 503: it is, but its LiveKit secrets are missing.
  const isJson = response.headers.get("content-type")?.includes("json");
  if (response.status === 404 || response.status === 503 || !isJson) {
    console.warn(`Voice chat is not set up (${response.status}). See SUPABASE_SETUP.md.`);
    return null;
  }

  const payload = (await response.json()) as { token?: string; url?: string; error?: string };
  if (!response.ok || !payload.token || !payload.url) {
    throw new Error(payload.error ?? "Could not join voice chat");
  }
  return { token: payload.token, url: payload.url };
}

export default function useVoice({ enabled, roomId }: UseVoiceOptions) {
  const roomRef = useRef<Room | null>(null);
  const audioElements = useRef<HTMLMediaElement[]>([]);
  // Raised by every connect and disconnect, so an attempt that was overtaken can tell.
  const attemptRef = useRef(0);
  const ruleRef = useRef<VoiceRule | null>(null);
  // The microphone was on when the rule switched it off, so it returns when talking is allowed again.
  const resumeMicRef = useRef(false);
  const micQueueRef = useRef(Promise.resolve());
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [muted, setMuted] = useState(true);
  const [speakingIds, setSpeakingIds] = useState<string[]>([]);
  const [connectedIds, setConnectedIds] = useState<string[]>([]);
  const [micEnabledIds, setMicEnabledIds] = useState<string[]>([]);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);

  const isAudible = (id: string) => ruleRef.current?.audibleIds.includes(id) ?? true;

  const applyRule = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    for (const person of room.remoteParticipants.values()) {
      for (const publication of person.audioTrackPublications.values()) {
        publication.setSubscribed(isAudible(person.identity));
      }
    }
    // One change at a time: a short night could otherwise end while the microphone is still closing.
    micQueueRef.current = micQueueRef.current.then(async () => {
      const own = room.localParticipant;
      const canSpeak = ruleRef.current?.canSpeak ?? true;
      if (roomRef.current !== room) return;
      try {
        if (!canSpeak && own.isMicrophoneEnabled) {
          await own.setMicrophoneEnabled(false);
          resumeMicRef.current = true;
          setMuted(true);
        } else if (canSpeak && resumeMicRef.current) {
          resumeMicRef.current = false;
          await own.setMicrophoneEnabled(true);
          setMuted(false);
        }
      } catch (error) {
        console.warn("Microphone:", error);
      }
    });
  }, []);

  /** Limits who talks and who is heard, for example at night. null lifts the limits. */
  const restrict = useCallback(
    (rule: VoiceRule | null) => {
      ruleRef.current = rule;
      applyRule();
    },
    [applyRule]
  );

  const closeRoom = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    audioElements.current.forEach((element) => {
      element.pause();
      element.srcObject = null;
      element.remove();
    });
    audioElements.current = [];
    if (room) {
      room.removeAllListeners();
      await room.disconnect();
    }
  }, []);

  const disconnect = useCallback(async () => {
    attemptRef.current += 1;
    setSpeakingIds([]);
    setConnectedIds([]);
    setMicEnabledIds([]);
    setNeedsAudioUnlock(false);
    resumeMicRef.current = false;
    setMuted(true);
    setStatus("idle");
    await closeRoom();
  }, [closeRoom]);

  const unlockPlayback = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await unlockAudio();
      await room.startAudio();
      setNeedsAudioUnlock(!room.canPlaybackAudio);
    } catch {
      setNeedsAudioUnlock(true);
    }
  }, []);

  const connect = useCallback(async () => {
    if (!enabled || !roomId) return;

    const attempt = ++attemptRef.current;
    const isCurrent = () => attempt === attemptRef.current;
    setStatus("connecting");

    try {
      const credentials = await fetchVoiceToken(roomId);
      if (!isCurrent()) return;
      if (!credentials) {
        setStatus("unavailable");
        return;
      }

      // Loaded only when a match uses voice: it is the largest part of the app.
      const [{ Room, RoomEvent, Track }, microphone] = await Promise.all([
        import("livekit-client"),
        requestMicrophone(),
      ]);
      await closeRoom();
      if (!isCurrent()) return;

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: MICROPHONE_OPTIONS,
      });

      const refresh = () => {
        if (!isCurrent()) return;
        const people = [room.localParticipant, ...room.remoteParticipants.values()];
        setConnectedIds(people.map((person) => person.identity));
        setMicEnabledIds(
          people.filter((person) => person.isMicrophoneEnabled).map((person) => person.identity)
        );
      };

      room
        .on(RoomEvent.TrackSubscribed, (track: RemoteTrack, publication: RemoteTrackPublication, person: RemoteParticipant) => {
          if (track.kind !== Track.Kind.Audio) return;
          if (!isAudible(person.identity)) {
            publication.setSubscribed(false);
            return;
          }
          const element = track.attach();
          element.setAttribute("playsinline", "true");
          document.body.appendChild(element);
          audioElements.current.push(element);
        })
        .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
          track.detach().forEach((element) => {
            audioElements.current = audioElements.current.filter((item) => item !== element);
            element.remove();
          });
        })
        .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
          setSpeakingIds(speakers.map((speaker) => speaker.identity));
        })
        .on(RoomEvent.ParticipantConnected, refresh)
        .on(RoomEvent.ParticipantDisconnected, refresh)
        .on(RoomEvent.TrackPublished, refresh)
        .on(RoomEvent.TrackUnpublished, refresh)
        .on(RoomEvent.TrackMuted, refresh)
        .on(RoomEvent.TrackUnmuted, refresh)
        .on(RoomEvent.AudioPlaybackStatusChanged, () => setNeedsAudioUnlock(!room.canPlaybackAudio))
        .on(RoomEvent.Reconnecting, () => setStatus("reconnecting"))
        .on(RoomEvent.Reconnected, () => {
          setStatus("connected");
          refresh();
        })
        .on(RoomEvent.Disconnected, () => {
          if (isCurrent()) setStatus("failed");
        });

      await room.connect(credentials.url, credentials.token);
      if (!isCurrent()) {
        room.removeAllListeners();
        await room.disconnect();
        return;
      }
      roomRef.current = room;
      setNeedsAudioUnlock(!room.canPlaybackAudio);

      let result = microphone;
      const canSpeak = ruleRef.current?.canSpeak ?? true;
      if (result === "granted" && !canSpeak) resumeMicRef.current = true;
      if (result === "granted" && canSpeak) {
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
        } catch (error) {
          console.warn("Microphone:", error);
          result = "no-device";
        }
      }
      if (!isCurrent()) return;

      setMuted(result !== "granted" || !canSpeak);
      setStatus(result === "granted" ? "connected" : result);
      refresh();
      applyRule();
    } catch (error) {
      if (!isCurrent()) return;
      console.warn("Voice chat:", error);
      setStatus("failed");
    }
  }, [applyRule, closeRoom, enabled, roomId]);

  const toggleMute = useCallback(async () => {
    const room = roomRef.current;
    if (!room) {
      await connect();
      return;
    }
    if (ruleRef.current && !ruleRef.current.canSpeak) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(muted);
      setMuted(!muted);
      setMicEnabledIds((ids) => {
        const own = room.localParticipant.identity;
        const others = ids.filter((id) => id !== own);
        return muted ? [...others, own] : others;
      });
    } catch (error) {
      console.warn("Microphone:", error);
      setStatus(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "permission-denied"
          : "no-device"
      );
    }
  }, [connect, muted]);

  const getAudioLevel = useCallback((playerId: string) => {
    const room = roomRef.current;
    if (!room) return 0;
    const person =
      room.localParticipant.identity === playerId
        ? room.localParticipant
        : room.remoteParticipants.get(playerId);
    return person?.audioLevel ?? 0;
  }, []);

  useEffect(() => {
    if (!enabled || !roomId) return;
    const timer = window.setTimeout(() => void connect(), 0);
    return () => {
      window.clearTimeout(timer);
      void disconnect();
    };
  }, [connect, disconnect, enabled, roomId]);

  return {
    status,
    muted,
    speakingIds,
    connectedIds,
    micEnabledIds,
    needsAudioUnlock,
    getAudioLevel,
    connect,
    toggleMute,
    unlockPlayback,
    restrict,
  };
}
