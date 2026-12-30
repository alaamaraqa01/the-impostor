import assert from "node:assert/strict";
import test from "node:test";
import { friendlyError, sessionProblem } from "./errors.ts";
import { t, tf, translateMessage, type TranslationKey } from "./i18n.ts";

test("a deleted or expired guest account is recognised, so creating a room can recover", () => {
  assert.equal(
    sessionProblem({
      code: "23503",
      message: 'insert or update on table "rooms" violates foreign key constraint "rooms_host_id_fkey"',
    }),
    "stale"
  );
  assert.equal(sessionProblem({ code: "refresh_token_not_found", message: "" }), "stale");
  assert.equal(sessionProblem({ code: "PGRST301", message: "JWT expired" }), "stale");
});

test("a login that is slightly ahead of the database clock is retried, not replaced", () => {
  assert.equal(sessionProblem({ code: "PGRST303", message: "JWT issued at future" }), "too-early");
});

test("ordinary failures never discard the player's account", () => {
  assert.equal(sessionProblem(new TypeError("Failed to fetch")), null);
  assert.equal(sessionProblem(new Error("Room is full")), null);
  assert.equal(sessionProblem({ code: "23505", message: "game_player_states_pkey" }), null);
});

test("raw database text never reaches the player", () => {
  const shown = friendlyError(
    { code: "23505", message: 'duplicate key value violates unique constraint "game_player_states_pkey"' },
    "Failed"
  );
  assert.doesNotMatch(shown, /duplicate key|pkey/);
});

test("placeholders are filled and errors are translated", () => {
  assert.equal(tf("en", "votingTitle", { round: 2 }), "Round 2 vote");
  assert.doesNotMatch(tf("ar", "waitingReady", { names: "Sam" }), /[{}]/);
  assert.notEqual(translateMessage("ar", "This room is full."), "This room is full.");
  assert.equal(translateMessage("en", "This room is full."), "This room is full.");
  assert.notEqual(t("ar", "howToPlay" as TranslationKey), t("en", "howToPlay" as TranslationKey));
});
