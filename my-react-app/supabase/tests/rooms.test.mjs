import assert from "node:assert/strict";
import test from "node:test";
import { id, num, admin, rpc, table } from "./helpers.mjs";
import { CHARACTERS } from "../../src/types/session.ts";
import { MAX_PLAYERS } from "../../src/lib/validation.ts";

test("a vanished player, impostor or host cannot block the table", async () => {
  const t = await table({ players: [1, 2, 3, 4], games: 2 });
  await rpc(2, "confirm_my_role_seen", t.room);
  await rpc(3, "expire_phase", t.room);
  assert.equal(await t.phase(), "role-reveal", "not before time is up");
  await assert.rejects(rpc(9, "expire_phase", t.room), /not a member/);
  await t.expire(); await rpc(3, "expire_phase", t.room);
  assert.equal(await t.phase(), "discussion");
  await rpc(1, "advance_shared_discussion", t.room); await t.vote(); await t.select(2);
  await rpc(1, "advance_shared_discussion", t.room); await t.vote();
  assert.equal(await t.phase(), "host-decision");
  await t.expire(); await rpc(3, "expire_phase", t.room);
  assert.equal(await t.phase(), "voting-final"); await t.vote();
  await t.expire(); await rpc(3, "expire_phase", t.room);
  const [r] = await rpc(2, "get_game_results", t.room);
  assert.equal(r.winner, "players"); assert.equal(r.impostor_guess, null);
  await assert.rejects(rpc(2, "start_next_game", t.room), /Only the host/);
  await admin("update game_live_state set updated_at = now() - interval '21 seconds'");
  await assert.rejects(rpc(9, "start_next_game", t.room), /Only the host/);
  await rpc(2, "start_next_game", t.room);
  assert.equal(await t.phase(), "role-reveal");
});

test("creation validates settings and codes stay unique", async () => {
  for (const bad of [["online", 2, 1, 1], ["online", 5, 4, 1], ["online", 5, 1, 11], ["casino", 5, 1, 1]])
    await assert.rejects(rpc(1, "create_configured_room", "Host", ...bad));
  await assert.rejects(rpc(1, "create_configured_room", "x".repeat(21), "online", 5, 1, 1));
  const codes = new Set();
  for (let i = 0; i < 20; i++) codes.add((await rpc(1, "create_configured_room", "Host", "online", 5, 1, 1))[0].room_code);
  assert.equal(codes.size, 20);
});

test("joining: bad code, duplicate name, full room, started game, reconnect", async () => {
  const t = await table({ start: false });
  await assert.rejects(rpc(4, "join_room", "ZZZZZZ", "Nour"), /Room not found/);
  await assert.rejects(rpc(4, "join_room", t.code, " host "), /already at the table/);
  await assert.rejects(rpc(4, "join_room", t.code, "N"), /too short/);
  assert.equal((await rpc(2, "join_room", t.code, "Again"))[0].join_room, t.room);
  assert.equal((await admin("select count(*)::int c from players"))[0].c, 3, "no duplicate seat");
  await admin("update rooms set max_players = 3");
  await assert.rejects(rpc(4, "join_room", t.code, "Nour"), /full/);
  await t.ready(); await rpc(1, "start_game", t.room);
  await assert.rejects(rpc(4, "join_room", t.code, "Nour"), /already started/);
  assert.equal((await rpc(2, "join_room", t.code, "Player 2"))[0].join_room, t.room, "a seated player can return mid-game");
});

test("starting: host only, enough players, everyone ready, once", async () => {
  const two = await table({ players: [1, 2], start: false }); await two.ready();
  await assert.rejects(rpc(1, "start_game", two.room), /At least 3/);
  const t = await table({ start: false });
  await assert.rejects(rpc(1, "start_game", t.room), /ready/);
  await t.ready();
  await assert.rejects(rpc(2, "start_game", t.room), /Only the host/);
  await rpc(1, "start_game", t.room);
  await assert.rejects(rpc(1, "start_game", t.room), /already started/);
});

test("timeouts: any member can finish an expired phase, nobody can do it early", async () => {
  const t = await table({ players: [1, 2, 3, 4] }); await t.confirm();
  await t.expire(); await rpc(3, "advance_shared_discussion", t.room);
  assert.equal(await t.phase(), "voting-1");
  await rpc(2, "submit_vote", t.room, id(1));
  await rpc(3, "finalize_voting_timeout", t.room);
  assert.equal(await t.phase(), "voting-1", "still running");
  await t.expire(); await assert.rejects(rpc(9, "finalize_voting_timeout", t.room), /not a member/);
  await rpc(3, "finalize_voting_timeout", t.room);
  assert.equal(await t.phase(), "round2-selection");
  for (let i = 0; i < 4; i++) {
    const before = (await t.live()).current_asker_user_id;
    await rpc(4, "finalize_selection_timeout", t.room);
    assert.equal((await t.live()).current_asker_user_id, before, "still running");
    await t.expire(); await rpc(4, "finalize_selection_timeout", t.room);
  }
  assert.equal(await t.phase(), "discussion");
  assert.equal((await t.live()).current_round, 2);
  const picks = await admin("select asker_user_id a, target_user_id b, round_number r from game_questions");
  for (const q of picks.filter((p) => p.r === 2)) {
    assert.notEqual(q.a, q.b);
    assert.ok(!picks.some((p) => p.r === 1 && p.a === q.a && p.b === q.b), "random picks follow the round 2 rule");
  }
});

test("leaving mid-game never blocks the table", async () => {
  const people = [1, 2, 3, 4, 5];
  let t = await table({ players: people });
  let quitter;
  const normal = async () => { const imp = await t.impostor(); return [5, 4].find((n) => n !== imp); };

  quitter = await normal(); // role reveal: the last unconfirmed player leaves
  await t.confirm(people.filter((n) => n !== quitter)); await rpc(quitter, "leave_room", t.room);
  assert.equal(await t.phase(), "discussion");

  t = await table({ players: people }); quitter = await normal(); // voting: the last voter leaves
  await t.confirm(); await rpc(1, "advance_shared_discussion", t.room);
  const rest = people.filter((n) => n !== quitter);
  await t.vote(rest); await rpc(quitter, "leave_room", t.room);
  assert.equal(await t.phase(), "round2-selection");

  while (num((await t.live()).current_asker_user_id) === 1 || num((await t.live()).current_asker_user_id) === (await t.impostor())) {
    const asker = num((await t.live()).current_asker_user_id); // selection: the current asker is removed by the host
    await rpc(asker, "save_round2_selection", t.room, (await rpc(asker, "get_round2_candidates", t.room))[0].user_id);
    await rpc(asker, "confirm_round2_selection", t.room);
  }
  const asker = num((await t.live()).current_asker_user_id);
  await assert.rejects(rpc(asker, "remove_player", t.room, id(1)), /Only the host/);
  await rpc(1, "remove_player", t.room, id(asker));
  assert.notEqual(num((await t.live()).current_asker_user_id ?? id(0)), asker);
  await t.select(2);
  assert.equal(await t.phase(), "discussion");
});

test("a match that cannot continue returns to the lobby without a winner", async () => {
  const t = await table(); await t.confirm();
  await rpc(1, "advance_shared_discussion", t.room); await t.vote();
  await rpc(3, "leave_room", t.room);
  assert.equal(await t.phase(), null);
  assert.deepEqual(await admin("select status, current_game_number g from rooms"), [{ status: "waiting", g: 0 }]);
  assert.equal((await admin("select 1 from game_match_scores")).length, 0);
});

test("host leaving closes the room for everyone", async () => {
  const t = await table(); await rpc(1, "leave_room", t.room);
  assert.equal((await admin("select (select count(*) from rooms) + (select count(*) from players) + (select count(*) from game_sessions) c"))[0].c, 0);
});

test("cleanup removes only stale rooms", async () => {
  await table({ start: false });
  assert.equal((await admin("select cleanup_stale_rooms() c"))[0].c, 0);
  await admin("update rooms set created_at = now() - interval '2 days'"); await admin("update players set joined_at = now() - interval '2 days'");
  assert.equal((await admin("select cleanup_stale_rooms() c"))[0].c, 1);
});

test("twenty players, each with their own character, play a whole match; the 21st is refused", async () => {
  await assert.rejects(rpc(1, "create_configured_room", "Host", "online", MAX_PLAYERS + 1, 1, 1), /between 3 and 20/);
  const players = Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1);
  const t = await table({ players: [1, 2, 3], impostors: 2, start: false });
  await assert.rejects(rpc(1, "update_room_settings", t.room, MAX_PLAYERS + 1, 2, 1), /Invalid room capacity/);
  await rpc(1, "update_room_settings", t.room, MAX_PLAYERS, 2, 1);
  for (const n of players.slice(3)) await rpc(n, "join_room", t.code, `Player ${n}`);
  await assert.rejects(rpc(21, "join_room", t.code, "Late"), /full/);

  for (const [i, n] of players.entries()) await rpc(n, "set_player_character", t.room, CHARACTERS[i].id);
  await assert.rejects(rpc(1, "set_player_character", t.room, "dragon"), /Unknown character/);
  assert.equal((await admin("select count(distinct character_id)::int c from players"))[0].c, MAX_PLAYERS);

  for (const n of players) await rpc(n, "set_ready", t.room, true);
  await rpc(1, "start_game", t.room);
  await t.confirm(players);
  assert.equal((await rpc(20, "get_round_questions", t.room)).length, MAX_PLAYERS);
  await rpc(1, "advance_shared_discussion", t.room);
  await t.vote(players);
  await t.select(2);
  assert.equal((await rpc(20, "get_round_questions", t.room)).length, MAX_PLAYERS);
  await rpc(1, "advance_shared_discussion", t.room);
  await t.vote(players);
  await rpc(1, "decide_round3", t.room, false);
  await t.vote(players);
  await rpc(await t.impostor(), "submit_impostor_guess", t.room, await t.word());
  assert.equal(await t.phase(), "results");
  assert.equal((await rpc(20, "get_session_results", t.room)).length, MAX_PLAYERS);
});

test("Round 2 is anyone but the player you asked in Round 1; Round 3 is anyone", async () => {
  const players = [1, 2, 3, 4];
  const t = await table({ players });
  const ring = new Map((await admin("select asker_user_id a, target_user_id b from game_questions where round_number = 1"))
    .map((row) => [num(row.a), num(row.b)]));
  assert.equal(new Set(ring.values()).size, 4, "everybody is asked once");
  await t.confirm(); await rpc(1, "advance_shared_discussion", t.room); await t.vote();

  while ((await t.phase()) === "round2-selection") {
    const asker = num((await t.live()).current_asker_user_id);
    const options = (await rpc(asker, "get_round2_candidates", t.room)).map((row) => num(row.user_id));
    assert.deepEqual(options, players.filter((n) => n !== asker && n !== ring.get(asker)));
    await assert.rejects(rpc(asker, "save_round2_selection", t.room, id(ring.get(asker))), /already asked/);
    await rpc(asker, "save_round2_selection", t.room, id(options[0]));
    await rpc(asker, "confirm_round2_selection", t.room);
  }
  await rpc(1, "advance_shared_discussion", t.room); await t.vote(); await rpc(1, "decide_round3", t.room, true);

  const asker = num((await t.live()).current_asker_user_id);
  assert.equal((await rpc(asker, "get_round3_candidates", t.room)).length, 3);
  await rpc(asker, "save_round3_selection", t.room, id(ring.get(asker)));
  await assert.rejects(rpc(asker, "save_round3_selection", t.room, id(asker)), /yourself/);
});
