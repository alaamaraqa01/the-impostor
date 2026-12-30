# Supabase setup

**Status on 2026-12-30: done.** `setup.sql` ran on the live project with a self-test PASS for each mode, and every row of `verify.sql` says PASS.
It includes the 20-player limit, all 20 characters and the asking rules (Round 2: anyone but the player you asked in Round 1; Round 3: anyone).
Nothing to run now. The steps below are for a new project or a later change. Still open: voice on the deployed site.

## Run this

Do it while nobody is playing, and publish the current frontend at the same time. Check first that
Dashboard -> **Database** -> **Backups** shows a recent backup.

1. From the project folder, copy the whole setup:

```powershell
Get-Content -Raw -Encoding UTF8 supabase\setup.sql | Set-Clipboard
```

2. Dashboard -> **SQL Editor** -> **New query** -> paste -> **Run**. Supabase may warn about a "destructive operation"; the
   table below lists what is replaced.
3. Expect three lines that start with `Self-test PASS` (online, local, pass_play). It is one transaction: if anything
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

Removing the `auth.users` links has one side effect: deleting a user in the Dashboard no longer deletes their seat; the
seat goes when the room does.

The original number of words offered to the impostor is unknown. This version offers 6 (the secret word plus 5). To change it,
edit `LIMIT 5` in `ensure_word_options` in `04-match.sql`.

### Running the files one by one

Not needed, but possible. Run all eight in this order without stopping: the database is only locked down after 07.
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
- **Realtime**: the setup publishes `rooms`, `players`, `game_live_state` and `game_reactions`. Nothing to click.
- **Storage**: not used. No buckets are needed.

## Optional: delete abandoned rooms

Dashboard -> **Integrations** -> **Cron** -> enable. Then run this file. Every hour it **permanently deletes** rooms with no
activity for 24 hours. The file also shows how to check and undo it.

```powershell
Get-Content -Raw -Encoding UTF8 supabase\optional\auto-cleanup.sql | Set-Clipboard
```

## Voice chat in production

Locally the Vite dev server issues voice tokens. A deployed site has no such server, so it needs the Edge Function.
Replace the placeholders. The values are in the LiveKit Cloud dashboard under **Settings -> Keys**; the project ref is in your Supabase URL.

```powershell
npx supabase login
```

```powershell
npx supabase secrets set LIVEKIT_URL=wss://YOUR-PROJECT.livekit.cloud LIVEKIT_API_KEY=YOUR_KEY LIVEKIT_API_SECRET=YOUR_SECRET --project-ref YOUR_PROJECT_REF
```

```powershell
npx supabase functions deploy livekit-token --no-verify-jwt --project-ref YOUR_PROJECT_REF
```

`--no-verify-jwt` is safe here because the function checks the user and their room membership itself.

## Environment variables

| Name | Example | Where from | Browser may see it? |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `https://YOUR_PROJECT_REF.supabase.co` | Supabase -> Settings -> API | Yes |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | Supabase -> Settings -> API Keys | Yes |
| `VITE_LIVEKIT_TOKEN_URL` (production only) | `https://YOUR_PROJECT_REF.supabase.co/functions/v1/livekit-token` | The deploy above | Yes |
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
