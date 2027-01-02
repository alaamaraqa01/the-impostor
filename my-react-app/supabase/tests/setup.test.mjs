import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { buildSetup } from "../build.mjs";
import { report, startOnce, sql, db, admin } from "./helpers.mjs";

test("setup.sql is up to date with supabase/sql", () => {
  assert.equal(sql("../setup.sql").replaceAll("\r\n", "\n"), buildSetup(), 'run "npm run sql"');
});

test("the leftover live trigger breaks Start; the setup switches it off and proves it", async () => {
  assert.deepEqual(report, ["Switched off old trigger game_sessions.legacy_player_states (legacy_create_player_states)",
    ...["online", "local", "pass_play"].map((m) => `Self-test PASS: ${m}, two full games`),
    ...["citizens", "mafia"].map((team) => `Mafia self-test PASS: a full match won by the ${team}`)]);
  assert.equal((await admin("select count(*)::int c from rooms"))[0].c, 0, "the self-test leaves nothing behind");
  assert.deepEqual(await admin("select tgname, tgenabled from pg_trigger where not tgisinternal and tgname in ('touch_votes', 'legacy_player_states') order by 1"),
    [{ tgname: "legacy_player_states", tgenabled: "D" }, { tgname: "touch_votes", tgenabled: "O" }], "harmless triggers stay on");
  assert.equal((await admin("select 1 from impostor_backup.definitions where kind = 'trigger'")).length, 1);

  await db.exec("alter table game_sessions enable trigger legacy_player_states");
  assert.match(await startOnce(), /duplicate key.*game_player_states_pkey/);
  await db.exec("alter table game_sessions disable trigger legacy_player_states");
  assert.equal(await startOnce(), undefined);
  await admin("delete from rooms");
});

test("a failed self-test cancels the whole setup", async () => {
  await db.exec("alter table game_match_outcomes add constraint odd check (game_number > 5)");
  await db.exec("alter table game_sessions enable trigger legacy_player_states");
  await assert.rejects(db.exec(sql("../setup.sql")), (error) => /Self-test failed \(online, game 1, [\w-]+\).*odd/.test(error.message)
    && /game_match_outcomes odd CHECK/.test(error.detail));
  await db.exec("rollback");
  assert.equal((await admin("select tgenabled e from pg_trigger where tgname = 'legacy_player_states'"))[0].e, "O");
  await db.exec("alter table game_match_outcomes drop constraint odd; alter table game_sessions disable trigger legacy_player_states");
});

test("the setup can be run twice, and verify.sql reports only PASS", async () => {
  await db.exec(sql("../setup.sql"));
  const rows = await admin(sql("../checks/verify.sql"));
  assert.ok(rows.length > 30);
  assert.deepEqual(rows.filter((r) => r.result !== "PASS"), []);
  assert.ok((await admin(sql("../checks/inspect.sql")))[0].schema_report.includes("submit_vote"));
  assert.ok((await admin("select 1 from impostor_backup.definitions where kind = 'policy'")).length > 0);
});

test("an older helper with other parameter names is replaced, and other tables keep their rules", async () => {
  assert.deepEqual(await admin("select oid::regprocedure::text f, proargnames a from pg_proc where proname = 'is_room_member'"),
    [{ f: "is_room_member(uuid)", a: ["p_room_id"] }]);
  assert.deepEqual(await admin("select policyname, cmd, roles::text, qual from pg_policies where tablename = 'other_feature'"),
    [{ policyname: "Members only", cmd: "SELECT", roles: "{authenticated}", qual: "is_room_member(room_id)" }]);
  assert.deepEqual(await admin("select policyname from pg_policies where policyname = 'old_member_read'"), []);
});

// The live project has a round2_selections_pkey that cannot hold one choice per player and room. Which columns it
// covers is unknown, so every candidate must work, along with equally narrow keys and limits on the other tables.
const narrow = "alter table round2_selections drop constraint round2_selections_pkey; alter table round2_selections add primary key ";
const variants = {
  "one row per room": `${narrow}(room_id)`,
  "one row per target": `${narrow}(room_id, target_user_id)`,
  "one row per player in all rooms": `${narrow}(asker_user_id);
    insert into rooms(code, host_id) select 'OLD', id from auth.users; insert into round2_selections select r.id, r.host_id, r.host_id from rooms r`,
  "narrow keys and limits on other tables": `
    alter table game_votes drop constraint game_votes_pkey; alter table game_votes add primary key (room_id, voter_user_id);
    create unique index one_question_per_target on game_questions(room_id, target_user_id);
    alter table game_questions add constraint two_rounds check (round_number <= 2);
    alter table game_live_state add constraint live_rounds check (current_round <= 2);
    alter table game_sessions add constraint session_rounds check (current_round <= 2)`,
};
for (const [name, change] of Object.entries(variants)) {
  test(`keys of the live project: ${name}`, async () => {
    const pg = new PGlite();
    await pg.exec(sql("base-schema.sql"));
    await pg.exec(`insert into auth.users values (gen_random_uuid()); ${change}`);
    const before = (await pg.query("select * from round2_selections")).rows;
    const lines = (await pg.exec(sql("../setup.sql"))).at(-1).rows.map((row) => row.result);
    assert.equal(lines.filter((line) => line.startsWith("Self-test PASS")).length, 3, lines.join("\n"));
    assert.deepEqual((await pg.query("select * from round2_selections")).rows, before, "existing rows stay");
    assert.deepEqual((await pg.query(sql("../checks/verify.sql"))).rows.filter((row) => row.result !== "PASS"), []);
    await pg.exec(sql("../setup.sql"));
    await pg.close();
  });
}

test("repeated old Round 2 choices move to the backup instead of blocking the new key", async () => {
  const pg = new PGlite();
  await pg.exec(sql("base-schema.sql"));
  await pg.exec(`insert into auth.users values (gen_random_uuid()); ${variants["one row per target"]};
    insert into rooms(code, host_id) select 'OLD', id from auth.users;
    insert into round2_selections select r.id, r.host_id, gen_random_uuid() from rooms r, generate_series(1, 3)`);
  const lines = (await pg.exec(sql("../setup.sql"))).at(-1).rows.map((row) => row.result);
  assert.ok(lines.includes("Moved 2 repeated rows of round2_selections to the backup"), lines.join("\n"));
  assert.equal((await pg.query("select * from round2_selections")).rows.length, 1);
  assert.equal((await pg.query("select * from impostor_backup.definitions where kind = 'row'")).rows.length, 2);
  await pg.close();
});

test("a room made for 30 people is lowered to 20 and stays usable", async () => {
  const pg = new PGlite();
  await pg.exec(sql("base-schema.sql"));
  await pg.exec("insert into auth.users values (gen_random_uuid())");
  await pg.exec(sql("../setup.sql"));
  await pg.exec(`alter table rooms drop constraint rooms_max_players_check;
    insert into rooms(code, host_id, max_players, impostor_count) select 'BIG', id, 30, 25 from auth.users`);
  await pg.exec(sql("../setup.sql"));
  const { rows } = await pg.query("update rooms set status = 'playing' where code = 'BIG' returning max_players, impostor_count");
  assert.deepEqual(rows, [{ max_players: 20, impostor_count: 18 }]);
  await pg.close();
});
