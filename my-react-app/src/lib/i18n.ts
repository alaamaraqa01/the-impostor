import type { GameMode } from "../types/session";
import { ar, ARABIC_MESSAGES } from "./i18n/ar.ts";
import { en } from "./i18n/en.ts";

export type Language = "en" | "ar";
export type TranslationKey = keyof typeof en;

// The older key held "en" for everybody who had never chosen, so it says nothing about a choice.
const LANGUAGE_KEY = "game-language";
const translations = { en, ar };

export const MODE_LABELS: Record<GameMode, TranslationKey> = {
  online: "online",
  local: "local",
  pass_play: "passPlay",
  mafia: "mafia",
};

export function getStoredLanguage(): Language {
  const stored = localStorage.getItem(LANGUAGE_KEY);
  return stored === "en" ? "en" : "ar";
}

export function storeLanguage(language: Language) {
  localStorage.setItem(LANGUAGE_KEY, language);
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
}

export function t(language: Language, key: TranslationKey) {
  return translations[language][key];
}

/** Fills {placeholders} in a translation. */
export function tf(
  language: Language,
  key: TranslationKey,
  values: Record<string, string | number>
) {
  return t(language, key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}

export function translateMessage(language: Language, message: string) {
  return language === "ar" ? (ARABIC_MESSAGES[message] ?? message) : message;
}
