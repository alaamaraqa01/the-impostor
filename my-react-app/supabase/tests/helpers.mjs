// Runs the real setup.sql in an in-process Postgres and plays through them as separate
// signed-in users, with grants and RLS enforced. Never touches the live project.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export const sql = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
export const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const num = (uuid) => Number(uuid.slice(-12));

export const db = new PGlite();
await db.exec(sql("base-schema.sql"));
for (let n = 1; n <= 40; n++) await db.query("insert into auth.users values ($1)", [id(n)]);
export const report = (await db.exec(sql("../setup.sql"))).at(-1).rows.map((row) => row.result);

// Seats three people and presses Start. Returns the error, if any.
export async function startOnce() {
  try {
    await db.transaction(async (tx) => {
      const act = (n, text, args) => tx.query("select set_config('request.jwt.claim.sub', $1, true)", [id(n)]).then(() => tx.query(text, args));
      const { room_id, room_code } = (await act(1, "select * from create_configured_room('Host', 'online', 5, 1, 1)")).rows[0];
      for (const n of [2, 3]) await act(n, "select join_room($1, $2)", [room_code, `Player ${n}`]);
      for (const n of [1, 2, 3]) await act(n, "select set_ready($1, true)", [room_id]);
      await act(1, "select start_game($1)", [room_id]);
    });
  } catch (error) { return error.message; }
}

export const admin = async (text, args = []) => (await db.query(text, args)).rows;
export const as = (n, text, args = [], role = "authenticated") =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [n ? id(n) : ""]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query(text, args)).rows;
  });
export const rpc = (n, fn, ...args) => as(n, `select * from ${fn}(${args.map((_, i) => `$${i + 1}`)})`, args);

export async function table({ players = [1, 2, 3], mode = "online", impostors = 1, games = 1, start = true } = {}) {
  await admin("delete from rooms");
  const [{ room_id: room, room_code: code }] = await rpc(players[0], "create_configured_room", "Host", mode, 10, impostors, games);
  for (const n of players.slice(1)) await rpc(n, "join_room", code, `Player ${n}`);
  const live = async () => (await admin("select * from game_live_state where room_id = $1", [room]))[0];
  const t = {
    room, code, live,
    phase: async () => (await live())?.phase ?? null,
    impostor: async () => num((await admin("select impostor_user_id i from game_sessions where room_id = $1", [room]))[0].i),
    word: async () => (await admin("select secret_word w from game_sessions where room_id = $1", [room]))[0].w,
    expire: () => admin("update game_live_state set turn_started_at = now() - interval '1 hour' where room_id = $1", [room]),
    ready: async () => { for (const n of players) await rpc(n, "set_ready", room, true); },
    confirm: async (who = players) => { for (const n of who) await rpc(n, "confirm_my_role_seen", room); },
    vote: async (who = players, pick) => {
      for (const [i, n] of who.entries()) await rpc(n, "submit_vote", room, id(pick && pick !== n ? pick : who[(i + 1) % who.length]));
    },
    select: async (round) => {
      while ((await t.phase()) === `round${round}-selection`) {
        const asker = num((await live()).current_asker_user_id);
        const options = await rpc(asker, `get_round${round}_candidates`, room);
        assert.ok(options.length > 0, "the asker always has someone to pick");
        await rpc(asker, `save_round${round}_selection`, room, options[0].user_id);
        await rpc(asker, `confirm_round${round}_selection`, room);
      }
    },
    toGuess: async (round3 = false) => {
      await t.confirm();
      await rpc(players[0], "advance_shared_discussion", room); await t.vote();
      await t.select(2);
      await rpc(players[0], "advance_shared_discussion", room); await t.vote();
      await rpc(players[0], "decide_round3", room, round3);
      if (round3) {
        await t.select(3);
        await rpc(players[0], "advance_shared_discussion", room); await t.vote();
      }
      assert.equal(await t.phase(), "voting-final"); await t.vote();
      assert.equal(await t.phase(), "impostor-guess");
    },
    guess: async (correct) => {
      const imp = await t.impostor(), word = await t.word();
      const options = (await rpc(imp, "get_impostor_word_options", room)).map((o) => o.option_word);
      await rpc(imp, "submit_impostor_guess", room, correct ? word : options.find((o) => o !== word));
    },
  };
  if (start) { await t.ready(); await rpc(players[0], "start_game", room); }
  return t;
}
