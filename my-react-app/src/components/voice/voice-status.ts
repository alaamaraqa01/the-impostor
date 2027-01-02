import type { VoiceStatus } from "../../hooks/use-voice";
import type { TranslationKey } from "../../lib/i18n";

export const VOICE_STATUS: Record<VoiceStatus, { label: TranslationKey; tone: string }> = {
  idle: { label: "voiceIdle", tone: "is-wait" },
  unavailable: { label: "voiceIdle", tone: "is-wait" },
  connecting: { label: "voiceConnecting", tone: "is-wait" },
  connected: { label: "voiceConnected", tone: "is-live" },
  reconnecting: { label: "voiceReconnecting", tone: "is-wait" },
  failed: { label: "voiceFailed", tone: "is-bad" },
  "permission-denied": { label: "voiceListening", tone: "is-wait" },
  "no-device": { label: "voiceListening", tone: "is-wait" },
};

export const VOICE_HINTS: Partial<Record<VoiceStatus, TranslationKey>> = {
  unavailable: "voiceUnavailable",
  "permission-denied": "voiceDeniedHint",
  "no-device": "voiceNoDeviceHint",
};
