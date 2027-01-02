import type { Language } from "../../lib/i18n";
import type { MafiaActions } from "../store";
import type { Say } from "../text";
import type { MafiaMatch, MafiaMe, MafiaPlayer, MafiaState } from "../types";

/** What every screen of a running match needs. */
export interface MatchView {
  say: Say;
  language: Language;
  state: MafiaState;
  match: MafiaMatch;
  me: MafiaMe;
  myId: string;
  isHost: boolean;
  offsetMs: number;
  busy: boolean;
  speakingIds: readonly string[];
  actions: MafiaActions;
  nameOf: (id: string | null | undefined) => string;
  playerOf: (id: string | null | undefined) => MafiaPlayer | undefined;
}
