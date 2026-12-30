import assert from "node:assert/strict";
import test from "node:test";
import { currentTurn, questionOrder } from "./turn.ts";
import { CHARACTERS, distinctLook } from "../types/session.ts";

const ring = [
  { askerId: "a", targetId: "b" },
  { askerId: "b", targetId: "c" },
  { askerId: "c", targetId: "a" },
];

test("each pair gets an equal share of the discussion, in order", () => {
  const at = (elapsed: number) => currentTurn(ring, elapsed, 180);
  assert.deepEqual(at(0), { askerId: "a", targetId: "b", number: 1, secondsLeft: 60 });
  assert.equal(at(59.9)?.askerId, "a");
  assert.deepEqual(at(60), { askerId: "b", targetId: "c", number: 2, secondsLeft: 60 });
  assert.equal(at(179)?.askerId, "c");
});

test("a clock slightly early or late still gives a turn", () => {
  assert.equal(currentTurn(ring, -3, 180)?.number, 1);
  assert.deepEqual(currentTurn(ring, 500, 180), { askerId: "c", targetId: "a", number: 3, secondsLeft: 0 });
  assert.equal(currentTurn([], 10, 180), null);
});

test("twenty people who join at once all end up looking different", () => {
  const joined = CHARACTERS.map(() => CHARACTERS[0].id);
  const looks = joined.map((look, index) => distinctLook(joined, index) ?? look);
  assert.equal(CHARACTERS.length, 20);
  assert.equal(new Set(looks).size, 20);
});

test("a look nobody else wears, or one chosen by hand, is kept", () => {
  assert.equal(distinctLook(["mask", "rose"], 0), null);
  assert.equal(distinctLook(["mask", "rose", "rose"], 2), null);
  assert.equal(distinctLook(["mask", "crown", "mask"], 2), "dagger");
});

test("whoever answered asks next, and everybody asks once", () => {
  const pairs = [["a", "c"], ["b", "a"], ["c", "d"], ["d", "b"]].map(([askerId, targetId]) => ({ askerId, targetId }));
  assert.deepEqual(questionOrder(pairs, 4).map((q) => q.askerId), ["a", "c", "d", "b"]);
  assert.deepEqual(questionOrder(pairs, 1767052800001).map((q) => q.askerId), ["b", "a", "c", "d"]);

  // Round 2: two people chose the same player.
  const chosen = [["a", "b"], ["b", "a"], ["c", "a"]].map(([askerId, targetId]) => ({ askerId, targetId }));
  assert.deepEqual(questionOrder(chosen, 0).map((q) => q.askerId), ["a", "b", "c"]);
  assert.deepEqual(questionOrder([], 7), []);
});
