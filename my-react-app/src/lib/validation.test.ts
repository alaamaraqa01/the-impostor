import assert from "node:assert/strict";
import test from "node:test";
import {
  hasDuplicateNames,
  isAllowedReaction,
  isValidCapacity,
  isValidGuess,
  isValidImpostorCount,
  isValidPlayerName,
  isValidRoomCode,
  maxImpostorsFor,
  playerNameError,
  roomCodeError,
} from "./validation.ts";
import { friendlyError, isMissingSchemaError } from "./errors.ts";

test("capacity stays between 3 and 20", () => {
  assert.equal(isValidCapacity(2), false);
  assert.equal(isValidCapacity(3), true);
  assert.equal(isValidCapacity(20), true);
  assert.equal(isValidCapacity(21), false);
});

test("impostor count always leaves two normal players", () => {
  assert.equal(maxImpostorsFor(3), 1);
  assert.equal(isValidImpostorCount(1, 3), true);
  assert.equal(isValidImpostorCount(2, 3), false);
  assert.equal(isValidImpostorCount(6, 8), true);
  assert.equal(isValidImpostorCount(7, 8), false);
});

test("duplicate names are detected without leaking roles", () => {
  assert.equal(hasDuplicateNames(["Alaa", "Sam", "alaa"]), true);
  assert.equal(hasDuplicateNames(["Alaa", "Sam"]), false);
});

test("reactions stay on the allowed set", () => {
  assert.equal(isAllowedReaction("😂"), true);
  assert.equal(isAllowedReaction("🗳️"), false);
});

test("player names and room codes are validated", () => {
  assert.equal(isValidPlayerName("A"), false);
  assert.equal(isValidPlayerName("Alaa"), true);
  assert.equal(playerNameError(""), "Enter your name to continue.");
  assert.equal(isValidRoomCode("AB12CD"), true);
  assert.equal(isValidRoomCode("ABC"), false);
  assert.equal(roomCodeError("12"), "Room codes are 6 characters.");
  assert.equal(isValidGuess("x"), false);
  assert.equal(isValidGuess("apple"), true);
});

test("schema and network errors become readable messages", () => {
  assert.equal(
    isMissingSchemaError({
      code: "PGRST202",
      message: "Could not find the function public.can_join_voice(p_room_id) in the schema cache",
    }),
    true
  );
  assert.match(
    friendlyError(
      { message: "Could not find the function public.can_join_voice(p_room_id) in the schema cache" },
      "Voice connection failed"
    ),
    /database setup/
  );
  assert.equal(
    friendlyError(new Error("Failed to fetch"), "Could not join"),
    "Network error. Check your connection and try again."
  );
});
