# Supabase setup

**To do (2027-01-02): run `supabase/mafia-setup.sql` once more.** An earlier version ran on the live project with both self-tests PASS. The new
version adds the "+30 seconds" and "Skip to the vote" buttons: two columns on `mafia_matches` (`done`, `extended`) and the functions
`mafia_add_time` and `mafia_done_talking`. It deletes no rows. Until then the two buttons stay hidden and Mafia works as before.
[supabase/MAFIA_SETUP_GUIDE.md](supabase/MAFIA_SETUP_GUIDE.md) has the complete SQL, the checks and the undo. It adds 7 tables, the
functions and access rules of Mafia, and two Realtime tables. No new secret, environment variable, bucket or Edge Function.

The rest of this page is about the whole database.

**Status on 2026-12-30: done.** `setup.sql` ran on the live project with a self-test PASS for each mode, and every row of `verify.sql` says PASS.
It includes the 20-player limit, all 20 characters and the asking rules (Round 2: anyone but the player you asked in Round 1; Round 3: anyone).
For these three modes there is nothing to run now. The steps below are for a new project or a later change. The voice function is deployed too; the published site needs the current frontend to use it.

## Run this

Do it while nobody is playing, and publish the current frontend at the same time. Check first that
Dashboard -> **Database** -> **Backups** shows a recent backup.

1. From the project folder, copy the whole setup:

```powershell
Get-Content -Raw -Encoding UTF8 supabase\setup.sql | Set-Clipboard
```

2. Dashboard -> **SQL Editor** -> **New query** -> paste -> **Run**. Supabase may warn about a "destructive operation"; the
   table below lists what is replaced.
3. Expect three lines that start with `Self-test PASS` (online, local, pass_play) and two with `Mafia self-test PASS`. It is one transaction: if anything
   fails, nothing changes. In that case copy the whole message.
4. Check the result. This only reads, and every row must say `PASS`:

```powershell
Get-Content -Raw -Encoding UTF8 supabase\checks\verify.sql | Set-Clipboard
```

**Fixed on 2026-12-29.** If you saw one of these, nothing was changed. Copy the new version with step 1 and run it in a new
query, not the text still open in the SQL Editor.

- `42P13: cannot change name of input parameter "_room_id"`: an older function used another parameter name.
- `Self-test failed (online, game 1, round2-selection) ... round2_selections_pkey`: the table's key had no room for one
  choice per player. The report now starts with `Replaced old key ...` lines for every key like that.

It is safe to run again. It drops no tables. It deletes no rows, with one exception: if repeated
leftover rows block a corrected key, the latest stays and the older ones move to `impostor_backup.definitions`.

## What is in it

`supabase/setup.sql` is generated from the files in `supabase/sql/`. Edit those, then run `npm run sql`. A test fails if you forget.

| File | Adds | Replaces or removes | Why |
|---|---|---|---|
| `01-prepare.sql` | Backup of your current functions, policies, constraints and triggers | Unique keys on the match tables that are too narrow for a match; CHECK constraints on phase, round, status and winner (recreated to fit all rounds); links from game tables to `auth.users`; switches off (does not delete) old triggers on the match tables; removes **all existing policies on the game tables** and every older version of the game functions | A match needs one row per player and round, the final vote needs new values, Pass & Play seats have no account, an old trigger made every match start fail, and PostgreSQL cannot rename the parameters of an old function in place |
| `02-tables.sql` | Room settings and timers, 6 tables | - | Modes, scores, reactions, multi-game sessions |
| `03-rooms.sql` | Create, join, leave, settings, Pass & Play seats | Older versions of the same functions | - |
| `04-match.sql` | Start, roles, discussion, time limits, rematch | Older versions; deletes 4 unused functions from the first turn-based version | - |
| `05-questions.sql` | Choosing who to question in Rounds 2 and 3 | Older versions | - |
| `06-voting-and-results.sql` | Votes, points, guess, results | Older versions, including the original `get_impostor_word_options` | - |
| `07-security.sql` | Member-only read policies, function permissions, Realtime tables | **All direct grants on the game tables** | One old "allow all" policy would defeat the new ones |
| `08-self-test.sql` | Two full test games per mode, then rolled back | - | Proves that matches can start and finish |
| `09` to `14-mafia-*.sql` | The Mafia mode: tables, rooms, match, actions, security, self-test | `can_join_voice` and the CHECK on `rooms.game_mode` | See the [Mafia guide](supabase/MAFIA_SETUP_GUIDE.md) |

Removing the `auth.users` links has one side effect: deleting a user in the Dashboard no longer deletes their seat; the
seat goes when the room does.

The original number of words offered to the impostor is unknown. This version offers 6 (the secret word plus 5). To change it,
edit `LIMIT 5` in `ensure_word_options` in `04-match.sql`.

### Running the files one by one

Not needed, but possible. For the three Impostor modes, run these eight in this order without stopping: the database is only locked down after 07.
Here "Success" on the last file means the self-test passed.

```powershell
Get-Content -Raw -Encoding UTF8 supabase\sql\01-prepare.sql | Set-Clipboard
```

```powershell
Get-Content -Raw -Encoding UTF8 supabase\sql\02-tables.sql | Set-Clipboard
```

```powershell
Get-Content -Raw -Encoding UTF8 supabase\sql\03-rooms.sql | Set-Clipboard
```

```powershell
Get-Content -Raw -Encoding UTF8 supabase\sql\04-match.sql | Set-Clipboard
```

```powershell
Get-Content -Raw -Encoding UTF8 supabase\sql\05-questions.sql | Set-Clipboard
```

```powershell
Get-Content -Raw -Encoding UTF8 supabase\sql\06-voting-and-results.sql | Set-Clipboard
```

```powershell
Get-Content -Raw -Encoding UTF8 supabase\sql\07-security.sql | Set-Clipboard
```

```powershell
Get-Content -Raw -Encoding UTF8 supabase\sql\08-self-test.sql | Set-Clipboard
```

## Dashboard settings

- **Authentication -> Sign In / Providers -> Anonymous sign-ins**: must be on. It was on when checked.
- **Realtime**: the setup publishes `rooms`, `players`, `game_live_state`, `game_reactions`, `mafia_matches` and `mafia_settings`. Nothing to click.
- **Storage**: not used. No buckets are needed.

## Optional: delete abandoned rooms

Dashboard -> **Integrations** -> **Cron** -> enable. Then run this file. Every hour it **permanently deletes** rooms with no
activity for 24 hours. The file also shows how to check and undo it.

```powershell
Get-Content -Raw -Encoding UTF8 supabase\optional\auto-cleanup.sql | Set-Clipboard
```

## Voice chat in production

`pnpm dev` hands out voice tokens itself. A published site has no such server, so it asks the Supabase Edge Function
`livekit-token`. Without it, players see "Voice chat is not available right now".

1. Dashboard -> **Edge Functions** -> **Secrets**. Copy the three LiveKit lines from `.env`, paste them as new secrets and save:

```powershell
Get-Content .env | Where-Object { $_ -match '^LIVEKIT_' } | Set-Clipboard
```

2. Dashboard -> **Edge Functions** -> **Deploy a new function** -> **Via Editor**. Name it exactly `livekit-token`, replace the sample
   code with this, and deploy:

```powershell
Get-Content -Raw -Encoding UTF8 supabase\functions\livekit-token\index.ts | Set-Clipboard
```

3. Open the function's settings and switch **Verify JWT** off. This is safe: the function checks the user and their room itself.
4. Publish the current frontend again.

Verify: this should print 401 (running, asks for a sign-in). 404 means not deployed, 503 means the secrets are missing.

```powershell
curl.exe -s -o NUL -w "%{http_code}" -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/livekit-token
```

## Environment variables

| Name | Example | Where from | Browser may see it? |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `https://YOUR_PROJECT_REF.supabase.co` | Supabase -> Settings -> API | Yes |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | Supabase -> Settings -> API Keys | Yes |
| `VITE_LIVEKIT_TOKEN_URL` (optional) | Another address for voice tokens | Not needed: the app uses the function of `VITE_SUPABASE_URL` | Yes |
| `LIVEKIT_URL` | `wss://YOUR-PROJECT.livekit.cloud` | LiveKit | Server only |
| `LIVEKIT_API_KEY` | `API...` | LiveKit | **Never** |
| `LIVEKIT_API_SECRET` | - | LiveKit | **Never** |

Local values go in `.env` (ignored by git); production `VITE_` values go in your host's settings.
Never put a Supabase secret or service-role key in this project.

## Undo

`01-prepare.sql` saves every original definition. To see them (read-only):

```powershell
Get-Content -Raw -Encoding UTF8 supabase\optional\show-backup.sql | Set-Clipboard
```

Restoring is manual: run the `definition` of what you want back. If the setup ran more than once, use the earliest `saved_at`.
To switch an old trigger back on, use the names from the setup report: `ALTER TABLE public.TABLE_NAME ENABLE TRIGGER TRIGGER_NAME;`

For a full record of the current schema (read-only):

```powershell
Get-Content -Raw -Encoding UTF8 supabase\checks\inspect.sql | Set-Clipboard
```
