import assert from "node:assert/strict";
import test from "node:test";
import { id, num, admin, as, rpc, table } from "./helpers.mjs";

test("questions: everyone sees this round's pairs, outsiders and other phases see none", async () => {
  const t = await table({ players: [1, 2, 3, 4] });
  assert.equal((await rpc(2, "get_round_questions", t.room)).length, 0);
  await t.confirm();
  const pairs = await rpc(2, "get_round_questions", t.room);
  assert.equal(new Set(pairs.map((p) => p.asker_user_id)).size, 4);
  assert.equal(new Set(pairs.map((p) => p.target_user_id)).size, 4);
  assert.ok(pairs.every((p) => p.asker_user_id !== p.target_user_id));
  await assert.rejects(rpc(9, "get_round_questions", t.room), /not a member/);
});

test("a vote for a round that just closed is refused, and cycling through names earns nothing", async () => {
  const t = await table({ players: [1, 2, 3, 4] }); await t.confirm();
  await rpc(1, "advance_shared_discussion", t.room);
  await assert.rejects(rpc(1, "submit_vote", t.room, id(2), null, "voting-final"), /already closed/);
  const imp = await t.impostor(), [a, b, c] = [1, 2, 3, 4].filter((n) => n !== imp);
  await rpc(a, "submit_vote", t.room, id(b)); await rpc(a, "submit_vote", t.room, id(imp)); await rpc(a, "submit_vote", t.room, id(b));
  await rpc(b, "submit_vote", t.room, id(imp)); await rpc(b, "submit_vote", t.room, id(a));
  await rpc(c, "submit_vote", t.room, id(imp)); await rpc(imp, "submit_vote", t.room, id(a));
  const points = Object.fromEntries((await admin("select user_id u, points p from game_match_scores")).map((r) => [num(r.u), r.p]));
  assert.deepEqual([points[a], points[b], points[c], points[imp]], [0, 50, 300, 0]);
});

test("invalid and repeated actions do not move the game", async () => {
  const t = await table(); await t.confirm();
  assert.equal(await t.phase(), "discussion");
  await assert.rejects(rpc(2, "advance_shared_discussion", t.room), /Only the host/);
  await rpc(1, "advance_shared_discussion", t.room);
  await rpc(2, "confirm_my_role_seen", t.room);
  assert.equal(await t.phase(), "voting-1", "a late role confirmation must not restart round 1");
  await assert.rejects(rpc(2, "submit_vote", t.room, id(2)), /yourself/);
  await assert.rejects(rpc(2, "submit_vote", t.room, id(9)), /not in this room/);
  await rpc(2, "submit_vote", t.room, id(1)); await rpc(2, "submit_vote", t.room, id(3));
  assert.deepEqual(await rpc(2, "get_voting_status", t.room), [{ voted_count: 1, total_players: 3, has_voted: true }]);
  await assert.rejects(rpc(1, "play_again", t.room), /not finished/);
  await assert.rejects(rpc(1, "start_next_game", t.room), /not finished/);
});

for (const [round3, correct] of [[false, true], [true, false]])
  test(`full match, round 3 ${round3 ? "played" : "skipped"}, impostor guess ${correct ? "right" : "wrong"}`, async () => {
    const t = await table({ players: [1, 2, 3, 4] });
    await t.toGuess(round3);
    const imp = await t.impostor(), other = imp === 1 ? 2 : 1;
    await assert.rejects(rpc(other, "get_impostor_word_options", t.room), /Only the impostor/);
    await assert.rejects(rpc(other, "submit_impostor_guess", t.room, await t.word()), /Only the impostor/);
    await assert.rejects(rpc(imp, "submit_impostor_guess", t.room, "not offered"), /available options/);
    const a = await rpc(imp, "get_impostor_word_options", t.room), b = await rpc(imp, "get_impostor_word_options", t.room);
    assert.deepEqual(a, b, "asking again must not narrow the choices");
    assert.equal(a.length, 6);
    await t.guess(correct);
    const [r] = await rpc(other, "get_game_results", t.room);
    assert.equal(r.winner, correct ? "impostor" : "players");
    assert.equal(r.guess_correct, correct);
    assert.equal(r.impostor_name, imp === 1 ? "Host" : `Player ${imp}`);
    assert.equal((await as(2, "select status, session_complete from rooms"))[0].session_complete, true);
    assert.equal((await rpc(other, "get_session_results", t.room)).length, 4);
  });

test("scoring: a correct suspect earns 300 + 200 + 100, the impostor earns 0", async () => {
  const t = await table(); await t.confirm(); const imp = await t.impostor();
  await rpc(1, "advance_shared_discussion", t.room); await t.vote([1, 2, 3], imp);
  await t.select(2); await rpc(1, "advance_shared_discussion", t.room); await t.vote([1, 2, 3], imp);
  await rpc(1, "decide_round3", t.room, false); await t.vote([1, 2, 3], imp);
  await t.guess(false);
  for (const row of await rpc(1, "get_session_results", t.room)) assert.equal(row.total_points, num(row.user_id) === imp ? 0 : 600);
});

test("impostor leaving during the guess gives the players the win and is still revealed", async () => {
  let t, imp;
  do { t = await table({ players: [1, 2, 3, 4] }); imp = await t.impostor(); } while (imp === 1);
  await t.toGuess(); await rpc(imp, "leave_room", t.room);
  const [r] = await rpc(1, "get_game_results", t.room);
  assert.equal(r.winner, "players"); assert.equal(r.impostor_name, `Player ${imp}`);
});

test("next game keeps scores and draws fresh secrets; a rematch starts clean", async () => {
  const t = await table({ games: 2 });
  await t.toGuess(); const first = await t.word(); await t.guess(false);
  await assert.rejects(rpc(2, "start_next_game", t.room), /Only the host/);
  await rpc(1, "start_next_game", t.room);
  assert.equal(await t.phase(), "role-reveal");
  assert.notEqual(await t.word(), first);
  for (const left of ["game_votes", "game_impostor_guesses", "round2_selections"]) assert.equal((await admin(`select 1 from ${left}`)).length, 0, left);
  assert.equal((await rpc(2, "get_session_results", t.room))[0].games.length, 1);
  await t.toGuess(); await t.guess(true);
  assert.equal((await rpc(2, "get_session_results", t.room))[0].games.length, 2);
  await assert.rejects(rpc(1, "start_next_game", t.room), /complete/);
  await assert.rejects(rpc(2, "play_again", t.room), /Only the host/);
  await rpc(1, "play_again", t.room);
  assert.deepEqual(await admin("select status, current_game_number g, session_complete s from rooms"), [{ status: "waiting", g: 0, s: false }]);
  assert.equal((await admin("select count(*)::int c from players where not is_ready"))[0].c, 3);
  await t.ready(); await rpc(1, "start_game", t.room); await t.toGuess(); await t.guess(false);
  assert.ok((await admin("select 1 from game_match_scores where breakdown ? 'round_1'")).length > 0, "rematch scores are counted");
});

test("Pass & Play: one device plays every seat, votes are untimed, outsiders cannot act", async () => {
  await admin("delete from rooms");
  const [{ room_id: room, room_code: code }] = await rpc(1, "create_configured_room", "Host", "pass_play", 6, 1, 1);
  for (const name of ["Sam", "Lina"]) await rpc(1, "add_pass_play_player", room, name);
  await assert.rejects(rpc(1, "add_pass_play_player", room, "sam"), /already at the table/);
  await assert.rejects(rpc(2, "join_room", code, "Nour"), /host device/);
  await rpc(1, "start_game", room);
  const seats = (await admin("select user_id u from players order by joined_at")).map((r) => r.u);
  const live = async () => (await admin("select * from game_live_state"))[0];
  await assert.rejects(rpc(2, "get_my_game_state", room, seats[1]), /host device/);
  for (const s of seats) await rpc(1, "confirm_my_role_seen", room, s);
  const vote = async () => { for (const [i, s] of seats.entries()) await rpc(1, "submit_vote", room, seats[(i + 1) % 3], s); };
  await rpc(1, "advance_shared_discussion", room);
  assert.equal((await live()).turn_started_at, null);
  await vote();
  while ((await live()).phase === "round2-selection") {
    const a = (await live()).current_asker_user_id;
    await rpc(1, "save_round2_selection", room, (await rpc(1, "get_round2_candidates", room, a))[0].user_id, a);
    await rpc(1, "confirm_round2_selection", room, a);
  }
  await rpc(1, "advance_shared_discussion", room); await vote();
  await rpc(1, "decide_round3", room, false); await vote();
  const [{ i, w }] = await admin("select impostor_user_id i, secret_word w from game_sessions");
  await rpc(1, "submit_impostor_guess", room, w, i);
  assert.equal((await rpc(1, "get_game_results", room))[0].winner, "impostor");
});
