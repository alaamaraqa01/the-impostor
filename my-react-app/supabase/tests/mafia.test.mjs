import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildMafiaGuide, buildMafiaSetup } from "../build.mjs";
import { id, num, admin, as, db, rpc, sql, startOnce } from "./helpers.mjs";

const SETTINGS = { mafia_count: 2, doctor_count: 1, investigator_count: 1, citizen_count: 3, discussion_seconds: 60, voting_seconds: 30,
  night_seconds: 20, revote_seconds: 20, reveal_role: true, doctor_self: true, doctor_repeat: false, tie_rule: "random" };
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

// A room with players 1..n. Player 1 is the host.
async function mafia(changes = {}, { start = true } = {}) {
  const settings = { ...SETTINGS, ...changes };
  const size = settings.mafia_count + settings.doctor_count + settings.investigator_count + settings.citizen_count;
  const everyone = range(size);
  await admin("delete from rooms");
  const [{ room_id: room, room_code: code }] = await rpc(1, "mafia_create_room", "Host", settings);
  for (const n of everyone.slice(1)) await rpc(n, "join_room", code, `Player ${n}`);
  for (const n of everyone) await rpc(n, "set_ready", room, true);
  const g = {
    room, code, everyone,
    match: async () => (await admin("select * from mafia_matches where room_id = $1", [room]))[0],
    phase: async () => (await g.match())?.phase,
    see: async (n) => (await rpc(n, "mafia_get_state", room))[0].mafia_get_state,
    rows: () => admin("select * from mafia_players where room_id = $1 order by seat", [room]),
    living: async (role) => (await g.rows()).filter((p) => p.alive && (!role || p.role === role)).map((p) => num(p.user_id)),
    others: async () => (await g.rows()).filter((p) => p.alive && p.role !== "mafia").map((p) => num(p.user_id)),
    // The clock runs out. Any device that asks next moves the match on.
    next: async (by) => {
      await admin("update mafia_matches set phase_ends_at = now() - interval '1 second' where room_id = $1", [room]);
      await g.see(by ?? (await g.living())[0]);
      return g.phase();
    },
    to: async (...phases) => { for (let i = 0; i < 60; i++) { if (phases.includes(await g.phase())) return; await g.next(); } assert.fail(`never reached ${phases}`); },
    act: (n, target) => rpc(n, "mafia_night_action", room, id(target)),
    vote: async (n, target) => { const m = await g.match(); return rpc(n, "mafia_vote", room, id(target), m.round, m.phase); },
    // Everybody votes for one player, who votes for somebody else.
    voteOut: async (target) => { for (const n of await g.living()) await g.vote(n, n === target ? (await g.living()).find((o) => o !== n) : target); },
    // Votes from a list of [voter, target].
    ballots: async (pairs) => { for (const [voter, target] of pairs) await g.vote(voter, target); },
    toNight2: async () => { await g.to("voting"); await g.voteOut((await g.living("citizen"))[0]); await g.to("mafia-pick"); },
    offline: (n) => admin("update mafia_presence set last_seen = now() - interval '5 minutes' where room_id = $1 and user_id = $2", [room, id(n)]),
  };
  if (start) await rpc(1, "mafia_start", room);
  return g;
}

test("mafia-setup.sql and the guide are up to date with supabase/sql", () => {
  const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.equal(file("mafia-setup.sql"), buildMafiaSetup(), 'run "npm run sql"');
  assert.equal(file("MAFIA_SETUP_GUIDE.md"), buildMafiaGuide(), 'run "npm run sql"');
});

test("the verification queries pass", async () => {
  assert.deepEqual((await admin(sql("../checks/verify-mafia.sql"))).filter((row) => row.result !== "PASS"), []);
});

test("settings: an impossible table is refused, and the room is as big as its roles", async () => {
  for (const wrong of [{ mafia_count: 0 }, { mafia_count: 5 }, { mafia_count: 2, citizen_count: 0 }, { citizen_count: 19 }, { citizen_count: -1 },
    { night_seconds: 1 }, { tie_rule: "coin" }, { reveal_role: null }])
    await assert.rejects(rpc(1, "mafia_create_room", "Host", { ...SETTINGS, ...wrong }), /Mafia needs|must be fewer|not allowed/, JSON.stringify(wrong));
  const g = await mafia({}, { start: false });
  assert.equal((await admin("select max_players m from rooms where id = $1", [g.room]))[0].m, 7);
  await assert.rejects(rpc(8, "join_room", g.code, "Player 8"), /full/);
  await assert.rejects(rpc(2, "mafia_save_settings", g.room, SETTINGS), /Only the host/);
  await assert.rejects(rpc(1, "mafia_save_settings", g.room, { ...SETTINGS, citizen_count: 2 }), /more players/);
  await rpc(1, "mafia_save_settings", g.room, { ...SETTINGS, citizen_count: 4 });
  await assert.rejects(rpc(1, "mafia_start", g.room), /must equal/);
  await rpc(1, "mafia_save_settings", g.room, SETTINGS);
  await rpc(3, "set_ready", g.room, false);
  await assert.rejects(rpc(1, "mafia_start", g.room), /must be ready/);
  await rpc(3, "set_ready", g.room, true);
  await assert.rejects(rpc(2, "mafia_start", g.room), /Only the host/);
  await rpc(1, "mafia_start", g.room);
  await assert.rejects(rpc(1, "mafia_start", g.room), /not finished/);
  await assert.rejects(rpc(1, "mafia_save_settings", g.room, SETTINGS), /only change in the lobby/);
});

test("roles: every table from 4 to 20 gets exactly what the host chose, at random", async () => {
  for (const [m, d, i, c] of [[1, 0, 0, 3], [1, 1, 1, 2], [2, 1, 1, 3], [3, 2, 1, 6], [5, 2, 2, 11]]) {
    const g = await mafia({ mafia_count: m, doctor_count: d, investigator_count: i, citizen_count: c });
    const count = Object.groupBy(await g.rows(), (p) => p.role);
    assert.deepEqual([m, d, i, c], ["mafia", "doctor", "investigator", "citizen"].map((role) => count[role]?.length ?? 0));
  }
  const hosts = new Set();
  for (let k = 0; k < 30 && hosts.size < 3; k++) hosts.add((await (await mafia({ mafia_count: 1, citizen_count: 2 })).rows())[0].role);
  assert.ok(hosts.size >= 3, "the host is not always the same role");
});

test("a role the host left out is never called at night", async () => {
  const g = await mafia({ mafia_count: 1, doctor_count: 0, investigator_count: 0, citizen_count: 5 });
  for (const n of g.everyone) await rpc(n, "mafia_confirm_role", g.room);
  const seen = [await g.phase()];
  for (let k = 0; k < 25 && !(seen.includes("mafia-pick") && seen.at(-1) === "night-result") && seen.at(-1) !== "results"; k++) seen.push(await g.next());
  assert.ok(seen.includes("mafia-pick") || seen.at(-1) === "results", seen.join(" > "));
  assert.ok(!seen.some((phase) => /^(doctor|investigator)-/.test(phase)), seen.join(" > "));
});

test("the first night: nobody dies, the Mafia meets, only the Investigator acts", async () => {
  const g = await mafia();
  const [boss, partner] = await g.living("mafia"), [doctor] = await g.living("doctor"), [sheikh] = await g.living("investigator");
  const knows = async (n) => (await g.see(n)).players.filter((p) => p.role && num(p.id) !== n).map((p) => num(p.id));
  assert.deepEqual(await knows(boss), [], "not before the meeting");
  for (const n of g.everyone.slice(0, -1)) await rpc(n, "mafia_confirm_role", g.room);
  assert.equal(await g.phase(), "role-reveal", "waits for everyone");
  await rpc(g.everyone.at(-1), "mafia_confirm_role", g.room);
  assert.equal(await g.phase(), "night-close");
  assert.deepEqual(await knows(boss), []);
  assert.equal(await g.next(), "mafia-meet");
  assert.deepEqual(await knows(boss), [partner]);
  for (const n of [doctor, sheikh, ...(await g.living("citizen"))]) assert.deepEqual(await knows(n), [], `${n} learns nothing`);
  await assert.rejects(g.act(boss, doctor), /cannot act now/);
  assert.equal(await g.next(), "mafia-close");
  assert.equal(await g.next(), "investigator-pick", "no Doctor tonight");
  for (const n of [boss, doctor]) await assert.rejects(g.act(n, sheikh), /cannot act now/);
  await assert.rejects(g.act(sheikh, sheikh), /another player/);
  await g.act(sheikh, boss);
  assert.deepEqual((await g.see(sheikh)).me.findings, [{ round: 1, userId: id(boss), isMafia: true }]);
  await assert.rejects(g.act(sheikh, doctor), /already investigated/);
  for (const n of [boss, doctor]) assert.ok(!JSON.stringify(await g.see(n)).includes('"isMafia"'), "the result is private");
  await g.next();
  assert.equal(await g.next(), "night-result");
  assert.equal((await g.match()).event.type, "first-night");
  assert.equal((await g.living()).length, 7);
  assert.equal(await g.next(), "discussion");
  assert.equal(await g.next(), "voting", "voting starts by itself");
});

test("voting: secret, once, never for yourself, and closed when everyone has voted", async () => {
  const g = await mafia(); await g.to("voting");
  await assert.rejects(g.vote(1, 1), /yourself/);
  await assert.rejects(g.vote(1, 30), /cannot be chosen/);
  await assert.rejects(g.vote(30, 1), /Only living/);
  await assert.rejects(rpc(1, "mafia_vote", g.room, id(2), 1, "revoting"), /already closed/);
  await g.vote(1, 2);
  await assert.rejects(g.vote(1, 3), /already voted/);
  const seen = await g.see(3);
  assert.equal(seen.players[0].voted, true);
  assert.equal(seen.players[1].voted, false);
  assert.ok(!JSON.stringify(seen).includes('"target_id"') && seen.me.vote === null, "only that a vote was cast");
  assert.equal((await g.see(1)).me.vote, id(2));
  for (const n of [3, 4, 5, 6, 7]) await g.vote(n, 2);
  await g.vote(2, 1);
  const { phase, event } = await g.match();
  assert.equal(phase, "vote-result");
  assert.deepEqual([event.type, event.userId, event.random], ["vote-kill", id(2), false]);
  assert.deepEqual(event.tally, [{ votes: 6, userId: id(2) }, { votes: 1, userId: id(1) }]);
  assert.equal(event.role, (await g.rows())[1].role);
});

test("the discussion: each player adds time once, and it ends when everybody wants to skip", async () => {
  const g = await mafia(); await g.to("discussion");
  const more = (n) => rpc(n, "mafia_add_time", g.room), skip = (n, done = true) => rpc(n, "mafia_done_talking", g.room, done);
  for (const n of g.everyone) await g.see(n);
  const before = await g.match();
  await skip(2); await Promise.all([more(1), more(2)]);
  const after = await g.match();
  assert.equal(after.phase_ends_at - before.phase_ends_at, 60_000);
  assert.deepEqual(after.done, [], "asking for time takes the wish to skip back");
  await assert.rejects(more(1), /already added time/);
  assert.equal((await g.see(5)).match.extended.length, 2);
  await assert.rejects(skip(30), /Only living players/);
  await assert.rejects(more(30), /Only living players/);

  for (const n of g.everyone.slice(1)) { await skip(n); await skip(n); }
  assert.equal(await g.phase(), "discussion", "one player still talks");
  assert.equal((await g.match()).done.length, 6, "a double tap counts once");
  await skip(7, false); await skip(1);
  assert.equal(await g.phase(), "discussion");
  await skip(7);
  assert.equal(await g.phase(), "voting");
  assert.deepEqual((await g.match()).done, []);
  await assert.rejects(more(3), /already over/);
  await assert.rejects(skip(3), /already over/);

  // The next day starts fresh. The dead have no say, and nobody waits for a player who is gone.
  const dead = (await g.living("citizen"))[0];
  await g.voteOut(dead); await g.to("discussion");
  const living = await g.living();
  for (const n of living) await g.see(n);
  await assert.rejects(skip(dead), /Only living players/);
  await more(living[0]);
  await g.offline(living[1]);
  for (const n of living.slice(2)) await skip(n);
  assert.equal(await g.phase(), "discussion");
  await skip(living[0]);
  assert.equal(await g.phase(), "voting");
});

test("voting is mandatory: the first day always eliminates exactly one player", async () => {
  for (let k = 0; k < 6; k++) {
    const g = await mafia({ tie_rule: "nobody" });
    await g.to("night-close"); await g.to("discussion");
    await g.to("night-close", "results");
    assert.equal((await g.rows()).filter((p) => p.died_by === "vote").length, 1);
  }
});

test("a tie leads to a talk and a second vote between the tied players only", async () => {
  for (const rule of ["random", "nobody"]) {
    const g = await mafia({ tie_rule: rule, mafia_count: 1, citizen_count: 5 });
    await g.to("voting"); await g.voteOut((await g.living("citizen"))[0]);
    await g.to("voting");
    const [a, b, ...rest] = await g.living();
    const split = [[a, b], [b, a], ...rest.map((n, i) => [n, i % 2 ? a : b])].slice(0, (rest.length >> 1) * 2 + 2);
    const late = (await g.living()).filter((n) => !split.some(([v]) => v === n));
    await g.ballots(split);
    for (const n of late) await admin("insert into mafia_votes values ($1, 2, 1, $2, $3, false)", [g.room, id(n), id(rest.find((o) => o !== n))]);
    if (late.length) await g.next();
    assert.equal((await g.match()).event.type, "tie");
    assert.deepEqual((await g.match()).candidates.map(num).sort((x, y) => x - y), [a, b].sort((x, y) => x - y));
    assert.equal(await g.next(), "revote-talk");
    assert.equal(await g.next(), "revoting");
    await assert.rejects(g.vote(a, rest[0]), /cannot be chosen/);
    const before = (await g.living()).length;
    await g.ballots(split);
    for (const n of late) await admin("insert into mafia_votes values ($1, 2, 2, $2, $3, false) on conflict do nothing", [g.room, id(n), id(a)]);
    if (late.length) { await admin("delete from mafia_votes where ballot = 2 and voter_id = $1", [id(late[0])]); }
    if ((await g.phase()) === "revoting") await g.next();
    const { event } = await g.match();
    const top = event.tally.filter((t) => t.votes === event.tally[0].votes);
    if (top.length > 1 && rule === "nobody") { assert.equal(event.type, "vote-nobody"); assert.equal((await g.living()).length, before); }
    else { assert.equal(event.type, "vote-kill"); assert.ok([a, b].includes(num(event.userId))); assert.equal((await g.living()).length, before - 1); }
  }
});

test("a normal night: the Mafia must agree, and sees each other's choice", async () => {
  const g = await mafia(); await g.toNight2();
  const [m1, m2] = await g.living("mafia"), [t1, t2] = await g.others();
  await assert.rejects(g.act(m1, m2), /one of its own/);
  await g.act(m1, t1);
  const pick = async (viewer, of) => (await g.see(viewer)).players.find((p) => num(p.id) === of).pick;
  assert.equal(await pick(m2, m1), id(t1));
  for (const n of await g.others()) assert.equal(await pick(n, m1), null, "the choice is hidden from everybody else");
  await g.act(m2, t2);
  await g.to("night-result");
  assert.equal((await g.match()).event.type, "night-saved", "no agreement, no victim");

  await g.to("voting"); await g.voteOut((await g.living("citizen"))[0]);
  if ((await g.match()).winner) return;
  await g.to("mafia-pick", "results");
  if ((await g.phase()) === "results") return;
  const [victim] = await g.others();
  for (const n of await g.living("mafia")) { await g.act(n, (await g.others()).at(-1)); await g.act(n, victim); }
  await g.to("night-result");
  const { event } = await g.match();
  assert.deepEqual([event.type, num(event.userId)], ["night-kill", victim], "a choice can change until time is up");
});

test("a disconnected Mafia member does not block the night, a connected one does", async () => {
  for (const connected of [true, false]) {
    const g = await mafia(); await g.toNight2();
    const [m1, m2] = await g.living("mafia"), [victim] = await g.others();
    await g.act(m1, victim);
    await g.see(m2); if (!connected) await g.offline(m2);
    for (let i = 0; i < 9 && (await g.phase()) !== "night-result"; i++) await g.next(m1);
    assert.equal((await g.match()).event.type, connected ? "night-saved" : "night-kill");
  }
});

test("the Doctor: saves in secret, and the host's rules about themselves and repeats hold", async () => {
  const g = await mafia({ mafia_count: 1, citizen_count: 5, doctor_self: false }); await g.toNight2();
  const [boss] = await g.living("mafia"), [doctor] = await g.living("doctor"), victim = (await g.living("citizen"))[0];
  await g.act(boss, victim); await g.to("doctor-pick");
  await assert.rejects(g.act(doctor, doctor), /cannot protect themselves/);
  await g.act(doctor, victim); await g.to("night-result");
  assert.deepEqual((await g.match()).event, { type: "night-saved" }, "says nothing about the Doctor or the target");
  await g.to("voting"); await g.voteOut((await g.living("citizen")).at(-1)); await g.to("doctor-pick");
  assert.equal((await g.see(doctor)).me.lastProtected, id(victim));
  await assert.rejects(g.act(doctor, victim), /last night/);
  await g.act(doctor, boss);

  const free = await mafia({ mafia_count: 1, citizen_count: 5, doctor_repeat: true }); await free.toNight2(); await free.to("doctor-pick");
  const [d2] = await free.living("doctor");
  await free.act(d2, d2); await free.to("voting"); await free.voteOut((await free.living("citizen"))[0]); await free.to("doctor-pick");
  await free.act(d2, d2);
});

test("the dead: no votes, no night actions, no secrets, no reactions", async () => {
  const g = await mafia({ mafia_count: 2, citizen_count: 5, reveal_role: false }); await g.to("voting");
  const [dead, partner] = await g.living("mafia");
  await g.voteOut(dead);
  assert.equal((await g.match()).event.role, null, "the role stays hidden if the host wants it so");
  await g.to("mafia-pick");
  const [target] = await g.others();
  await assert.rejects(g.act(dead, target), /cannot act now/);
  await g.act(partner, target);
  const ghost = await g.see(dead);
  assert.ok(ghost.players.every((p) => p.pick === null), "the dead do not follow the Mafia");
  for (const n of await g.others()) assert.equal((await g.see(n)).players.find((p) => num(p.id) === dead).role, null);
  await assert.rejects(rpc(partner, "send_reaction", g.room, "👀"), /Reactions are off/, "nobody signals at night");
  await g.to("discussion");
  await assert.rejects(rpc(dead, "send_reaction", g.room, "👀"), /Reactions are off/);
  await rpc((await g.living())[0], "send_reaction", g.room, "👀");
  await g.to("voting");
  await assert.rejects(g.vote(dead, (await g.living())[0]), /Only living/);
});

test("a dead Doctor is still called at night when roles are hidden, so the silence reveals nothing", async () => {
  for (const reveal_role of [false, true]) {
    const g = await mafia({ reveal_role, citizen_count: 5 }); await g.to("voting");
    await g.voteOut((await g.living("doctor"))[0]); await g.to("mafia-close");
    assert.equal(await g.next(), reveal_role ? "investigator-pick" : "doctor-pick");
  }
});

test("the citizens win when the last Mafia member is gone, and everything is revealed", async () => {
  const g = await mafia({ mafia_count: 1, citizen_count: 3 }); await g.to("voting");
  const [boss] = await g.living("mafia");
  await g.voteOut(boss); await g.next();
  const seen = await g.see(boss);
  assert.deepEqual([seen.match.phase, seen.match.winner, seen.match.endsAt], ["results", "citizens", null]);
  assert.ok(seen.players.every((p) => p.role && p.stats));
  assert.deepEqual(seen.wins, { mafia: 0, citizens: 1 });
  await assert.rejects(g.act(boss, 1), /cannot act now/);
  await assert.rejects(g.vote(1, 2), /already closed/);
  await rpc(1, "mafia_start", g.room);
  const again = await g.see(1);
  assert.deepEqual([again.match.number, again.match.phase, again.me.findings], [2, "role-reveal", []]);
  assert.ok(again.players.every((p) => p.alive && (num(p.id) === 1 || p.role === null)), "no old roles leak into the new match");
});

test("the Mafia wins when it is no longer outnumbered, and the host can return to the lobby", async () => {
  const g = await mafia();
  for (let day = 0; day < 4 && (await g.phase()) !== "results"; day++) {
    await g.to("voting", "results");
    if ((await g.phase()) === "voting") await g.voteOut((await g.others())[0]);
    await g.to("mafia-pick", "results");
    if ((await g.phase()) === "mafia-pick") { const [v] = await g.others(); for (const n of await g.living("mafia")) await g.act(n, v); }
    await g.to("discussion", "results");
  }
  assert.equal((await g.match()).winner, "mafia");
  await assert.rejects(rpc(2, "mafia_back_to_lobby", g.room), /Only the host/);
  await rpc(1, "mafia_back_to_lobby", g.room);
  const lobby = await g.see(2);
  assert.equal(lobby.match, null);
  assert.ok(!JSON.stringify(lobby).includes('"role"'), "the lobby knows no roles");
});

test("leaving: the match goes on, the host role passes on, and nobody blocks a phase", async () => {
  const g = await mafia({ mafia_count: 1, citizen_count: 5 });
  for (const n of [2, 3, 4, 5, 6, 7]) await g.see(n);
  for (const n of [2, 3, 4, 5, 6, 7, 8]) await rpc(n, "mafia_confirm_role", g.room);
  await rpc(1, "mafia_leave", g.room);
  const m = await g.match();
  if (m.phase === "results") return; // The host was the only Mafia member.
  assert.equal(m.phase, "night-close", "the last missing confirmation is gone");
  assert.equal(num((await admin("select host_id h from rooms where id = $1", [g.room]))[0].h), 2);
  assert.equal((await g.rows())[0].died_by, "left");
  await assert.rejects(g.see(1), /not a member/);
  await g.to("voting");
  const stay = await g.living(), gone = stay.find((n) => n !== 2 && n !== undefined && n !== stay[0]);
  const isMafia = (await g.living("mafia")).includes(gone);
  for (const n of stay.filter((n) => n !== gone)) await g.vote(n, n === stay[0] ? stay.at(-1) : stay[0]);
  await rpc(gone, "mafia_leave", g.room);
  assert.equal(await g.phase(), isMafia ? "results" : "vote-result", "their vote is not waited for");
});

test("a tied player who walks out settles the day", async () => {
  const g = await mafia({ mafia_count: 1, citizen_count: 5 }); await g.to("voting");
  const [a, b] = await g.living("citizen"), rest = (await g.living()).filter((n) => n !== a && n !== b);
  await g.ballots([[a, b], [b, a], ...rest.map((n, i) => [n, i % 2 ? a : b])]);
  assert.equal((await g.match()).event.type, "tie");
  await g.to("revoting"); await rpc(a, "mafia_leave", g.room);
  assert.deepEqual([(await g.match()).event.type, num((await g.match()).event.userId)], ["vote-left", a]);
});

test("reconnection: the same seat, role and choices; a stranger gets nothing", async () => {
  const g = await mafia(); await g.toNight2();
  const [boss] = await g.living("mafia"), [target] = await g.others();
  await g.act(boss, target); await g.offline(boss);
  assert.equal((await g.see(target)).players.find((p) => num(p.id) === boss).online, false);
  await rpc(boss, "join_room", g.code, "Somebody else");
  const back = await g.see(boss);
  assert.deepEqual([back.me.role, back.me.target], ["mafia", id(target)]);
  assert.equal(back.players.find((p) => num(p.id) === boss).online, true);
  await assert.rejects(rpc(30, "join_room", g.code, "Late"), /already started/);
  await assert.rejects(g.see(30), /not a member/);
});

test("the host: cannot remove a connected player mid-match; can be replaced only when gone", async () => {
  const g = await mafia(); await g.to("discussion");
  for (const n of g.everyone) await g.see(n);
  await assert.rejects(rpc(1, "remove_player", g.room, id(3)), /connected player/);
  await assert.rejects(rpc(2, "remove_player", g.room, id(3)), /Only the host/);
  await g.offline(3); await rpc(1, "remove_player", g.room, id(3));
  await g.see(1);
  assert.equal((await g.rows())[2].died_by, "left");
  await assert.rejects(rpc(2, "mafia_claim_host", g.room), /still connected/);
  await g.offline(1); await rpc(2, "mafia_claim_host", g.room);
  assert.equal((await g.see(2)).hostId, id(2));
  await assert.rejects(rpc(30, "mafia_claim_host", g.room), /not a member/);
  await rpc(2, "cancel_room", g.room);
  assert.equal((await admin("select 1 from mafia_players")).length, 0, "closing the room removes every trace");
});

test("security: direct reads, writes and internal functions are refused", async () => {
  const g = await mafia(); await g.toNight2();
  for (const secret of ["mafia_players", "mafia_night_actions", "mafia_votes", "mafia_presence", "mafia_history"])
    await assert.rejects(as(1, `select * from ${secret}`), /permission denied/, secret);
  for (const write of ["update mafia_matches set phase = 'results', winner = 'mafia'", "update mafia_settings set reveal_role = true",
    "insert into mafia_votes select id, 1, 1, auth.uid(), auth.uid() from rooms", "delete from mafia_matches", "update mafia_players set role = 'mafia'"])
    await assert.rejects(as(1, write), /permission denied/, write);
  for (const call of [["mafia_advance", g.room], ["mafia_finish", g.room, "mafia"], ["mafia_eliminate", g.room, id(2), "vote"], ["mafia_close_vote", g.room],
    ["mafia_resolve_night", g.room], ["mafia_winner", g.room], ["mafia_set_status", g.room, "waiting"], ["mafia_store_settings", g.room, SETTINGS],
    ["mafia_role_is_called", g.room, "doctor"], ["mafia_settle_departures", g.room]])
    await assert.rejects(rpc(1, ...call), /permission denied/, call[0]);
  for (const open of ["mafia_matches", "mafia_settings"]) {
    assert.equal((await as(1, `select * from ${open}`)).length, 1);
    assert.equal((await as(30, `select * from ${open}`)).length, 0, "strangers see no rows");
    await assert.rejects(as(0, `select * from ${open}`, [], "anon"), /permission denied/);
  }
  await assert.rejects(as(0, "select mafia_get_state($1)", [g.room], "anon"), /permission denied/);
  // The public row must not say who was chosen tonight.
  const [victim] = await g.others(); for (const n of await g.living("mafia")) await g.act(n, victim);
  const row = (await as(1, "select * from mafia_matches"))[0];
  assert.ok(row.event.type === "vote-kill" && row.event.userId !== id(victim));
});

test("the Impostor's buttons do not work on a Mafia room, and the Impostor still starts", async () => {
  const g = await mafia({}, { start: false });
  await assert.rejects(rpc(1, "start_game", g.room), /Mafia room/);
  await rpc(1, "mafia_start", g.room);
  await assert.rejects(rpc(1, "play_again", g.room), /Mafia room/);
  assert.equal((await rpc(2, "can_join_voice", g.room))[0].can_join_voice, true);
  assert.equal((await rpc(30, "can_join_voice", g.room))[0].can_join_voice, false);
  assert.equal(await startOnce(), undefined);
});

test("many players acting at the same moment cannot break a vote", async () => {
  const g = await mafia(); await g.to("voting");
  const living = await g.living();
  const results = await Promise.allSettled(living.flatMap((n) => [g.vote(n, n === 1 ? 2 : 1), g.vote(n, n === 1 ? 2 : 1), g.see(n)]));
  assert.ok(results.some((r) => r.status === "rejected"));
  assert.equal((await admin("select 1 from mafia_votes where round = 1")).length, 7);
  assert.equal((await g.rows()).filter((p) => !p.alive).length, 1);
});

// Last, because it takes Mafia out of the test database.
test("undo: pausing stops new rooms, removing deletes only Mafia, and the setup brings it back", async () => {
  const g = await mafia();
  await db.exec(sql("../optional/pause-mafia.sql"));
  await assert.rejects(rpc(2, "mafia_create_room", "Other", SETTINGS), /permission denied/);
  assert.equal((await g.see(1)).match.phase, "role-reveal", "a running match goes on");

  const [{ room_id: online }] = await rpc(9, "create_configured_room", "Online host", "online", 5, 1, 1);
  await db.exec(sql("../optional/remove-mafia.sql"));
  assert.deepEqual(await admin("select id from rooms"), [{ id: online }], "the other rooms stay");
  assert.equal((await admin("select count(*)::int c from pg_class where relname like 'mafia\\_%'"))[0].c, 0);
  assert.equal((await admin("select count(*)::int c from pg_proc where proname like 'mafia\\_%'"))[0].c, 0);
  assert.equal((await rpc(9, "can_join_voice", online))[0].can_join_voice, true);

  await db.exec(sql("../mafia-setup.sql"));
  assert.deepEqual((await admin(sql("../checks/verify-mafia.sql"))).filter((row) => row.result !== "PASS"), []);
  assert.deepEqual(await admin("select id from rooms"), [{ id: online }]);
});
