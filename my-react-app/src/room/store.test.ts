import assert from "node:assert/strict";
import test from "node:test";
import type { LiveGameState } from "../types/game.ts";
import { createRoomStore } from "./store.ts";

const live = (phase: LiveGameState["phase"], patch: Partial<LiveGameState> = {}): LiveGameState => ({
  room_id: "room",
  phase,
  current_round: 1,
  current_question_id: null,
  current_asker_user_id: null,
  current_target_user_id: null,
  turn_started_at: null,
  turn_duration_seconds: 60,
  ...patch,
});

function openStore() {
  const store = createRoomStore();
  store.openRoom({ roomId: "room", roomCode: "ABC123", currentUserId: "me" });
  return store;
}

test("a vote chosen in one round never carries into the next, even between two votes in a row", () => {
  const store = openStore();
  store.applyLiveState(live("voting-3"));
  store.set({ selectedVote: "sam", myVote: "sam" });
  store.applyLiveState(live("voting-3", { turn_duration_seconds: 30 }));
  assert.equal(store.get().selectedVote, "sam", "an update within the round keeps it");
  store.applyLiveState(live("voting-final"));
  assert.deepEqual([store.get().selectedVote, store.get().myVote], [null, null]);
});

test("late answers are ignored after a newer request, a new room or a new seat", () => {
  const store = openStore();
  const first = store.begin("game", true);
  const second = store.begin("game", true);
  assert.deepEqual([first(), second()], [false, true]);
  store.setActor("sam");
  assert.equal(second(), false);

  const room = store.begin("live");
  store.openRoom({ roomId: "other", roomCode: "XYZ789", currentUserId: "me" });
  assert.equal(room(), false);
});

test("passing the device, a new match and leaving all forget the secrets", () => {
  const store = openStore();
  const secret = { gameState: { isImpostor: false, secretWord: "Pyramid" } };

  store.set({ ...secret, selectedVote: "sam", impostorWordOptions: ["Pyramid"] });
  store.setActor("sam");
  assert.deepEqual(
    [store.get().gameState, store.get().selectedVote, store.get().impostorWordOptions],
    [null, null, []]
  );

  store.applyLiveState(live("results"));
  store.set(secret);
  store.applyLiveState(live("role-reveal"));
  assert.equal(store.get().gameState, null);

  store.set(secret);
  (globalThis as { sessionStorage?: unknown }).sessionStorage = { removeItem() {}, getItem: () => null };
  store.closeRoom("This room is closed.");
  assert.deepEqual(
    [store.get().gameState, store.get().roomId, store.get().liveState, store.get().error],
    [null, null, null, "This room is closed."]
  );
});

test("a look chosen here shows at once and survives an older answer, until the database decides again", () => {
  const store = openStore();
  const seat = (characterId: string) => [{ id: "me", rowId: "1", name: "Me", isHost: true, isReady: false, characterId }];
  const look = () => store.get().players[0].characterId;
  store.set({ players: seat("mask") });
  store.chooseLook("me", "crown");
  assert.equal(look(), "crown");
  store.set({ players: seat("mask") });
  assert.equal(look(), "crown", "a late answer with the old look");
  store.releaseLook("me");
  store.set({ players: seat("rose") });
  assert.equal(look(), "rose");
  store.chooseLook("me", "crown");
  store.releaseLook("me", "rose");
  assert.equal(look(), "rose", "a refused choice goes back");
});

test("only the player whose turn it is sees a saved choice as their own", () => {
  const store = openStore();
  const turn = { current_asker_user_id: "me", current_target_user_id: "sam" };
  store.applyLiveState(live("round2-selection", turn));
  assert.deepEqual([store.get().selectionSaved, store.get().currentSelectionTargetId], [true, "sam"]);
  store.applyLiveState(live("round2-selection", { ...turn, current_asker_user_id: "sam", current_target_user_id: "me" }));
  assert.equal(store.get().selectionSaved, false);
});

test("the revealed Impostor is forgotten as soon as the guess is over", () => {
  const store = openStore();
  store.applyLiveState(live("impostor-guess"));
  store.set({ revealedImpostorIds: ["sam"], impostorWordOptions: ["Pyramid"] });
  store.applyLiveState(live("impostor-guess"));
  assert.deepEqual(store.get().revealedImpostorIds, ["sam"], "an update during the guess keeps it");
  store.applyLiveState(live("results"));
  assert.deepEqual([store.get().revealedImpostorIds, store.get().impostorWordOptions], [[], []]);
});
