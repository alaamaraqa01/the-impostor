import assert from "node:assert/strict";
import test from "node:test";
import { id, num, admin, as, rpc, table } from "./helpers.mjs";

test("roles: right number of impostors, and each player learns only their own", async () => {
  const t = await table({ players: [1, 2, 3, 4, 5], impostors: 2 });
  const word = await t.word();
  let impostors = 0;
  for (const n of [1, 2, 3, 4, 5]) {
    const [s] = await rpc(n, "get_my_game_state", t.room);
    if (s.is_impostor) impostors++;
    assert.equal(s.secret_word, s.is_impostor ? null : word);
    assert.equal(s.impostor_user_id, null);
    assert.equal(s.impostor_name, null);
  }
  assert.equal(impostors, 2);
  await assert.rejects(rpc(9, "get_my_game_state", t.room), /not a member/);
});

test("roles are spread across the table", async () => {
  const seen = new Set();
  for (let i = 0; i < 25; i++) seen.add(await (await table()).impostor());
  assert.deepEqual([...seen].sort(), [1, 2, 3]);
});

test("security: direct reads, writes and internal functions are refused", async () => {
  const t = await table();
  for (const secret of ["game_sessions", "game_player_states", "game_questions", "game_votes", "game_impostor_guesses", "game_words",
    "round2_selections", "round3_selections", "room_used_words", "game_vote_history"])
    await assert.rejects(as(2, `select * from ${secret}`), /permission denied/, secret);
  for (const write of ["update rooms set status = 'finished'", "update rooms set host_id = auth.uid()", "update players set is_ready = true",
    "delete from players", "update game_live_state set phase = 'results'", "update game_match_scores set points = 999",
    "insert into game_match_scores(room_id, game_number, user_id, display_name) select id, 1, auth.uid(), 'x' from rooms"])
    await assert.rejects(as(2, write), /permission denied/, write);
  for (const call of [["is_impostor_in_room", t.room, id(1)], ["finish_match", t.room], ["reset_match_state", t.room], ["pick_secret_word", t.room],
    ["begin_shared_discussion", t.room, 1], ["ensure_word_options", t.room], ["resolve_departure", t.room, id(1)]])
    await assert.rejects(rpc(2, ...call), /permission denied/, call[0]);
  for (const outsider of ["rooms", "players", "game_live_state"]) {
    assert.equal((await as(9, `select * from ${outsider}`)).length, 0, `${outsider} hidden from outsiders`);
    assert.ok((await as(2, `select * from ${outsider}`)).length > 0);
    await assert.rejects(as(0, `select * from ${outsider}`, [], "anon"), /permission denied/);
  }
  await assert.rejects(as(0, "select join_room('AAAAAA', 'Nour')", [], "anon"), /permission denied/);
  await t.confirm(); await rpc(1, "advance_shared_discussion", t.room);
  await assert.rejects(rpc(9, "submit_vote", t.room, id(1)), /not a member/);
  // Passing someone else's id must not cast their vote.
  await rpc(2, "submit_vote", t.room, id(1), id(3));
  assert.deepEqual((await admin("select voter_user_id v from game_votes")).map((r) => num(r.v)), [2]);
});

test("scores stay hidden while a game runs (they would reveal the impostor)", async () => {
  const t = await table(); await t.confirm();
  await rpc(1, "advance_shared_discussion", t.room); await t.vote();
  assert.ok((await admin("select 1 from game_match_scores")).length > 0);
  assert.equal((await as(2, "select * from game_match_scores")).length, 0);
  assert.equal((await rpc(2, "get_session_results", t.room)).length, 0);
  await assert.rejects(rpc(2, "get_game_results", t.room), /not available/);
});
