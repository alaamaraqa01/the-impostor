// Who looks like what. The ids are stable: a town character has the id stored in players.character_id,
// and a role portrait has the id of its role plus a variant.
import type { HairStyle } from "../../types/session";
import { characterLook } from "../../types/session.ts";
import type { Role } from "../types";

export type Outfit =
  | "trench" | "apron" | "workApron" | "cardigan" | "bowtie" | "overalls" | "waistcoat" | "gown"
  | "stripes" | "raincoat" | "robe" | "uniform" | "smock" | "rollneck"
  | "don" | "donna" | "labcoat" | "sage" | "seer";

export type Extra =
  | "press" | "flower" | "pencil" | "book" | "wrench" | "watch" | "earrings" | "tape" | "pipe" | "quill"
  | "scarf" | "badge" | "choker" | "paint" | "fur" | "brooch" | "loupe" | "wheat" | "anchorPin" | "note"
  | "stethoscope" | "headMirror" | "amulet" | "veil";

export type Backdrop = "town" | "mafia" | "doctor" | "investigator";

export interface Art {
  id: string;
  skin: string;
  hairStyle: HairStyle | "fedora" | "wideHat" | "turban" | "hood";
  hair: string;
  outfit: Outfit;
  cloth: string;
  trim: string;
  extras: readonly Extra[];
  backdrop: Backdrop;
  glow: string;
  eyes: string;
  soft?: boolean;
  beard?: boolean;
  glasses?: boolean;
  older?: boolean;
}

interface Townsfolk {
  job: [en: string, ar: string];
  outfit: Outfit;
  cloth: string;
  trim: string;
  extras: readonly Extra[];
  glow: string;
  eyes: string;
  soft?: boolean;
  older?: boolean;
}

/** The people of the town: a trade, clothes and something of their own for each of the 20 characters. */
export const TOWN: Record<string, Townsfolk> = {
  mask: { job: ["The Journalist", "الصحفي"], outfit: "trench", cloth: "#9a7b55", trim: "#3d4f63", extras: ["press"], glow: "#e0a458", eyes: "#4b6a82" },
  crown: { job: ["The Florist", "بائعة الورد"], outfit: "apron", cloth: "#4f7357", trim: "#e9dcc3", extras: ["flower"], glow: "#e58f6b", eyes: "#4f7a3f", soft: true },
  dagger: { job: ["The Carpenter", "النجار"], outfit: "workApron", cloth: "#7d3f2a", trim: "#b98a56", extras: ["pencil"], glow: "#d98244", eyes: "#4a2d1a" },
  lantern: { job: ["The Teacher", "المعلمة"], outfit: "cardigan", cloth: "#6a3f6f", trim: "#f0e2cf", extras: ["book"], glow: "#b789d6", eyes: "#5a3a20", soft: true },
  raven: { job: ["The Pianist", "عازف البيانو"], outfit: "bowtie", cloth: "#20242f", trim: "#f2ece0", extras: ["note"], glow: "#7fa6d9", eyes: "#2d1b10" },
  key: { job: ["The Mechanic", "الميكانيكي"], outfit: "overalls", cloth: "#35566f", trim: "#c8b89a", extras: ["wrench"], glow: "#66b3c9", eyes: "#3f6f8c" },
  coin: { job: ["The Banker", "المصرفي"], outfit: "waistcoat", cloth: "#5b4630", trim: "#d9b366", extras: ["watch"], glow: "#d7b05c", eyes: "#3c2a18", older: true },
  rose: { job: ["The Singer", "المغنية"], outfit: "gown", cloth: "#9c2f5b", trim: "#f0c987", extras: ["earrings"], glow: "#ea7aa5", eyes: "#3a2013", soft: true },
  pearl: { job: ["The Seamstress", "الخياطة"], outfit: "cardigan", cloth: "#2c6e70", trim: "#f3e6d2", extras: ["tape"], glow: "#6fc7bd", eyes: "#37504a", soft: true },
  compass: { job: ["The Sailor", "البحّار"], outfit: "stripes", cloth: "#26415f", trim: "#eef0ee", extras: ["anchorPin"], glow: "#6c9fd0", eyes: "#2f5d73" },
  feather: { job: ["The Poet", "الشاعرة"], outfit: "smock", cloth: "#31508c", trim: "#f4cfd9", extras: ["quill"], glow: "#8aa7ea", eyes: "#4a2f1b", soft: true },
  anchor: { job: ["The Fisherman", "الصياد"], outfit: "raincoat", cloth: "#c89a2b", trim: "#4d3b1a", extras: ["pipe"], glow: "#e6c25a", eyes: "#2a180d" },
  candle: { job: ["The Baker", "الخبّازة"], outfit: "apron", cloth: "#a2583a", trim: "#f6efe2", extras: ["wheat"], glow: "#efae66", eyes: "#5d7f58", soft: true },
  shield: { job: ["The Farmer", "المزارع"], outfit: "robe", cloth: "#b59c74", trim: "#5d4a2f", extras: [], glow: "#d9b878", eyes: "#3b2413", older: true },
  clover: { job: ["The Postman", "ساعي البريد"], outfit: "uniform", cloth: "#3f5a3a", trim: "#d8b65c", extras: ["badge"], glow: "#97c071", eyes: "#4f8263" },
  star: { job: ["The Dancer", "الراقصة"], outfit: "gown", cloth: "#7c2336", trim: "#f2d5b0", extras: ["choker"], glow: "#f08a8a", eyes: "#20120c", soft: true },
  moon: { job: ["The Painter", "الرسامة"], outfit: "smock", cloth: "#6d78ab", trim: "#efe6d4", extras: ["paint"], glow: "#a6aee8", eyes: "#4a3020", soft: true },
  wolf: { job: ["The Hunter", "الصيّاد البري"], outfit: "rollneck", cloth: "#39403a", trim: "#8a6a48", extras: ["fur"], glow: "#d08a55", eyes: "#5b7a6a" },
  violet: { job: ["The Librarian", "أمينة المكتبة"], outfit: "cardigan", cloth: "#5a4a78", trim: "#ece5f2", extras: ["brooch"], glow: "#b6a0e0", eyes: "#56708a", soft: true, older: true },
  ember: { job: ["The Clockmaker", "صانع الساعات"], outfit: "waistcoat", cloth: "#5f2b2b", trim: "#cfa35a", extras: ["loupe"], glow: "#d9825f", eyes: "#3a2415", older: true },
};

const CLOTH_ON_HEAD = new Set<HairStyle>(["cap", "beanie", "hijab"]);

const person = (id: string): Art => {
  const look = characterLook(id);
  const { outfit, cloth, trim, extras, glow, eyes, soft, older } = TOWN[look.id];
  return {
    id: `town-${look.id}`, skin: look.skin, hairStyle: look.hairStyle,
    // Cloth on the head is a bright game colour in the table view. Here it sits in evening light.
    hair: CLOTH_ON_HEAD.has(look.hairStyle) ? `color-mix(in srgb, ${look.hair} 74%, #3a3340)` : look.hair,
    beard: look.beard, glasses: look.glasses, backdrop: "town", outfit, cloth, trim, extras, glow, eyes, soft, older,
  };
};

const MAFIA = { backdrop: "mafia", glow: "#c0273d" } as const;
const DOCTOR = { backdrop: "doctor", outfit: "labcoat", cloth: "#eef4f8", glow: "#6bb8f0" } as const;
const SEER = { backdrop: "investigator", glow: "#e2b64f" } as const;

const ROLE_ART: Record<Exclude<Role, "citizen">, readonly Art[]> = {
  mafia: [
    { id: "mafia-don", skin: "#d8a47c", hairStyle: "fedora", hair: "#15110f", outfit: "don", cloth: "#16131a", trim: "#7d1227", extras: [], eyes: "#8a1c2c", beard: true, ...MAFIA },
    { id: "mafia-donna", skin: "#efc3a2", hairStyle: "wideHat", hair: "#1a0d10", outfit: "donna", cloth: "#1a1118", trim: "#8f1730", extras: ["earrings", "veil"], eyes: "#6e1b26", soft: true, ...MAFIA },
  ],
  doctor: [
    { id: "doctor-hakim", skin: "#dca77d", hairStyle: "short", hair: "#2a1d17", trim: "#2f6fb0", extras: ["stethoscope", "headMirror"], eyes: "#2f6a94", glasses: true, ...DOCTOR },
    { id: "doctor-salma", skin: "#eebd97", hairStyle: "bun", hair: "#4a2415", trim: "#2b82b8", extras: ["stethoscope"], eyes: "#3b7f93", soft: true, ...DOCTOR },
  ],
  investigator: [
    { id: "investigator-sheikh", skin: "#c08a5d", hairStyle: "turban", hair: "#d9d4cc", outfit: "sage", cloth: "#43246e", trim: "#e2b64f", extras: ["amulet"], eyes: "#c8912c", beard: true, older: true, ...SEER },
    { id: "investigator-seer", skin: "#d9a377", hairStyle: "hood", hair: "#2b163f", outfit: "seer", cloth: "#56308a", trim: "#e8c063", extras: ["amulet"], eyes: "#b98428", soft: true, ...SEER },
  ],
};

/** A citizen keeps the face they chose: the town is full of different people. */
export function roleArt(role: Role, characterId: string): Art {
  if (role === "citizen") return person(characterId);
  const variants = ROLE_ART[role];
  return variants[TOWN[characterLook(characterId).id].soft ? variants.length - 1 : 0];
}

export const townArt = person;
