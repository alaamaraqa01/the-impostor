import assert from "node:assert/strict";
import test from "node:test";
import { CHARACTERS } from "../types/session.ts";
import { roleArt, TOWN } from "./art/cast.ts";
import { mafiaText, type MafiaTextKey } from "./text.ts";
import {
  agreedTarget, balancedRoles, blockedReason, DEFAULT_SETTINGS, isAwake, nextPollMs, ROLES, settingsProblem, toggleRole, totalRoles, voiceRule,
} from "./rules.ts";
import type { MafiaMatch, MafiaMe, MafiaPhase, MafiaPlayer } from "./types";

const match = (phase: MafiaPhase, more: Partial<MafiaMatch> = {}): MafiaMatch => ({
  number: 1, phase, round: 2, startedAt: "", endsAt: null, candidates: null, event: null, winner: null, ...more,
});
const me = (more: Partial<MafiaMe> = {}): MafiaMe => ({
  role: "citizen", alive: true, confirmed: true, vote: null, target: null, lastProtected: null, findings: [], ...more,
});
const player = (id: string, more: Partial<MafiaPlayer> = {}): MafiaPlayer => ({
  id, name: id, characterId: "mask", online: true, ready: true, alive: true, ...more,
});

test("suggested roles are playable for every table size, and 7 players match the example", () => {
  assert.deepEqual(balancedRoles(7), { mafia_count: 2, doctor_count: 1, investigator_count: 1, citizen_count: 3 });
  for (let n = 4; n <= 20; n++) {
    assert.equal(totalRoles(balancedRoles(n)), n);
    assert.equal(settingsProblem(balancedRoles(n), n), null, `${n} players`);
  }
});

test("the Doctor and the Investigator are in or out, and the table keeps its size", () => {
  const without = toggleRole(balancedRoles(7), "doctor_count");
  assert.deepEqual(without, { mafia_count: 2, doctor_count: 0, investigator_count: 1, citizen_count: 4 });
  assert.deepEqual(toggleRole(without, "doctor_count"), balancedRoles(7));
  assert.deepEqual(balancedRoles(20, without), { mafia_count: 5, doctor_count: 0, investigator_count: 1, citizen_count: 14 });
  // A room made before this rule may hold two Doctors.
  assert.deepEqual(toggleRole({ ...balancedRoles(7), doctor_count: 2 }, "doctor_count"), { ...without, citizen_count: 5 });
  // Without a citizen to replace, the table grows by one.
  assert.equal(totalRoles(toggleRole({ mafia_count: 1, doctor_count: 0, investigator_count: 1, citizen_count: 0 }, "doctor_count")), 3);
  for (let n = 4; n <= 20; n++) assert.equal(settingsProblem(balancedRoles(n, { doctor_count: 0, investigator_count: 0 }), n), null, `${n} players`);
});

test("impossible settings are named", () => {
  const roles = (mafia_count: number, citizen_count: number) => ({ mafia_count, doctor_count: 0, investigator_count: 0, citizen_count });
  assert.equal(settingsProblem(roles(1, 2)), "tooFewPlayers");
  assert.equal(settingsProblem(roles(2, 19)), "tooManyPlayers");
  assert.equal(settingsProblem(roles(3, 3)), "tooManyMafia");
  assert.equal(settingsProblem(roles(1, 4), 6), "moreSeatsThanRoles");
});

test("only the called role opens its eyes, and never somebody who is out", () => {
  assert.ok(isAwake(match("mafia-pick"), me({ role: "mafia" })));
  assert.ok(!isAwake(match("mafia-pick"), me({ role: "doctor" })));
  assert.ok(!isAwake(match("mafia-pick"), me({ role: "mafia", alive: false })));
  assert.ok(!isAwake(match("mafia-close"), me({ role: "mafia" })));
});

test("who can be chosen follows the host's rules", () => {
  const blocked = (phase: MafiaPhase, mine: MafiaMe, target: MafiaPlayer, settings = DEFAULT_SETTINGS) =>
    blockedReason(match(phase, { candidates: ["a", "b"] }), mine, settings, "me", target);
  assert.equal(blocked("voting", me(), player("me")), "self");
  assert.equal(blocked("voting", me(), player("c")), null);
  assert.equal(blocked("revoting", me(), player("c")), "notTied");
  assert.equal(blocked("voting", me(), player("a", { alive: false })), "dead");
  assert.equal(blocked("mafia-pick", me({ role: "mafia" }), player("a", { role: "mafia" })), "team");
  assert.equal(blocked("doctor-pick", me({ role: "doctor" }), player("me")), null);
  assert.equal(blocked("doctor-pick", me({ role: "doctor" }), player("me"), { ...DEFAULT_SETTINGS, doctor_self: false }), "self");
  assert.equal(blocked("doctor-pick", me({ role: "doctor", lastProtected: "a" }), player("a")), "lastNight");
});

test("the Mafia agrees only when every living member has the same target", () => {
  const mafia = (id: string, pick: string | null, alive = true) => player(id, { role: "mafia", pick, alive });
  assert.equal(agreedTarget([mafia("a", "x"), mafia("b", "x"), player("x")]), "x");
  assert.equal(agreedTarget([mafia("a", "x"), mafia("b", "y")]), null);
  assert.equal(agreedTarget([mafia("a", "x"), mafia("b", null)]), null);
  assert.equal(agreedTarget([mafia("a", "x"), mafia("b", null, false)]), "x");
});

test("voice: silent at night, and the living never hear those who are out", () => {
  const players = [player("a"), player("b", { alive: false })];
  assert.deepEqual(voiceRule(match("mafia-pick"), me(), players), { canSpeak: false, audibleIds: [] });
  assert.deepEqual(voiceRule(match("discussion"), me(), players), { canSpeak: true, audibleIds: ["a"] });
  assert.deepEqual(voiceRule(match("discussion"), me({ alive: false }), players), { canSpeak: false, audibleIds: ["a"] });
  assert.deepEqual(voiceRule(match("results"), me({ alive: false }), players), { canSpeak: true, audibleIds: ["a", "b"] });
});

test("the next question comes at the deadline and never in a tight loop", () => {
  const now = Date.now();
  const ends = (ms: number) => match("voting", { endsAt: new Date(now + ms).toISOString() });
  assert.equal(nextPollMs(ends(60_000), now), 2_500);
  assert.equal(nextPollMs(ends(1_000), now), 1_120);
  assert.equal(nextPollMs(ends(-5_000), now), 400);
  assert.equal(nextPollMs(null, now), 5_000);
});

test("all 20 characters have their own citizen portrait, and every role has one", () => {
  assert.deepEqual(Object.keys(TOWN).sort(), CHARACTERS.map(({ id }) => id).sort());
  assert.equal(new Set(CHARACTERS.map(({ id }) => roleArt("citizen", id).id)).size, 20);
  for (const role of ROLES) for (const { id } of CHARACTERS) assert.match(roleArt(role, id).id, role === "citizen" ? /^town-/ : new RegExp(`^${role}-`));
});

test("every text exists in both languages with the same placeholders", () => {
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(mafiaText.en) as MafiaTextKey[]) {
    assert.ok(mafiaText.ar[key], key);
    assert.deepEqual(holes(mafiaText.ar[key]), holes(mafiaText.en[key]), key);
  }
});
