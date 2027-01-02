type SoundName =
  | "join"
  | "leave"
  | "start"
  | "phase"
  | "vote"
  | "voteDone"
  | "results"
  | "guess"
  | "click"
  | "ready"
  | "night"
  | "dawn"
  | "out";

const SOUND_KEY = "impostor-sound-enabled";

let audioContext: AudioContext | null = null;
let unlocked = false;

function context() {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  return audioContext;
}

export function isSoundEnabled() {
  return localStorage.getItem(SOUND_KEY) !== "off";
}

export function setSoundEnabled(next: boolean) {
  localStorage.setItem(SOUND_KEY, next ? "on" : "off");
}

export async function unlockAudio() {
  try {
    const ctx = context();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    unlocked = ctx.state === "running";
  } catch {
    unlocked = false;
  }
}

export function installAudioUnlock() {
  if (typeof window === "undefined") return () => undefined;

  const unlock = () => {
    void unlockAudio();
  };

  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
  window.addEventListener("touchstart", unlock, { passive: true });

  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    window.removeEventListener("touchstart", unlock);
  };
}

function tone(frequency: number, duration: number, gainValue: number, delay = 0) {
  const ctx = context();
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = frequency;
  gain.gain.value = 0;
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  const start = ctx.currentTime + delay;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(gainValue, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

export async function playSound(name: SoundName) {
  if (!isSoundEnabled()) return;
  try {
    await unlockAudio();
    if (!unlocked && context().state !== "running") return;
    if (name === "join") tone(520, 0.12, 0.05);
    if (name === "leave") tone(280, 0.14, 0.05);
    if (name === "start") {
      tone(392, 0.12, 0.06);
      tone(523, 0.16, 0.06, 0.1);
    }
    if (name === "phase") tone(440, 0.1, 0.04);
    if (name === "vote") tone(610, 0.08, 0.05);
    if (name === "voteDone") tone(700, 0.16, 0.05);
    if (name === "results") {
      tone(349, 0.18, 0.06);
      tone(523, 0.22, 0.06, 0.14);
    }
    if (name === "guess") tone(300, 0.18, 0.05);
    if (name === "click") tone(480, 0.06, 0.03);
    if (name === "ready") tone(660, 0.1, 0.045);
    if (name === "night") {
      tone(146, 0.9, 0.07);
      tone(220, 0.8, 0.035, 0.12);
    }
    if (name === "dawn") {
      tone(392, 0.3, 0.045);
      tone(494, 0.3, 0.045, 0.16);
      tone(587, 0.5, 0.045, 0.32);
    }
    if (name === "out") {
      tone(330, 0.35, 0.06);
      tone(247, 0.4, 0.06, 0.28);
      tone(165, 0.9, 0.07, 0.6);
    }
  } catch {
    // Autoplay restrictions should never break gameplay.
  }
}
