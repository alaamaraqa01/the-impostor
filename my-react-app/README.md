# The Impostor

A real-time party game. Everyone gets the same secret word except the impostor, who has to blend in. Three modes: Online
(with voice), Local devices, and Pass & Play on one device. It also contains a second game, **Mafia**: 4 to 20 players, each on
their own device, with no human moderator. Arabic (the default) and English. The first page asks
which of the two games to play; in Arabic the Impostor is called "برا السالفة".

## Run it

```powershell
pnpm install
```

```powershell
pnpm dev
```

The database needs [SUPABASE_SETUP.md](SUPABASE_SETUP.md) once, and [the Mafia guide](supabase/MAFIA_SETUP_GUIDE.md) for Mafia; the first also lists the environment variables.

| Command | What it does |
|---|---|
| `npm test` | Unit tests, plus the real SQL in an in-process Postgres |
| `npm run lint` / `npm run build` | Lint / type-check and production build |
| `npm run sql` | Rebuilds `setup.sql`, `mafia-setup.sql` and the Mafia guide from `supabase/sql/` |

## Where things are

| Folder | Contents |
|---|---|
| `src/room/` | Game state, database calls, Realtime, and every action a player can take |
| `src/mafia/` | The Mafia mode: screens, rules, texts, and the drawn characters in `art/` |
| `src/pages/`, `src/components/` | Screens and their parts |
| `src/lib/` | Translations, validation, errors, sound, sign-in |
| `supabase/sql/` | Database functions and rules, one topic per file |
| `supabase/checks/`, `supabase/optional/` | Read-only checks; automatic cleanup and backup viewer |
| `server/`, `supabase/functions/` | Voice tokens: local development, production |

More: [audit](PROJECT_AUDIT.md), [roadmap](DEVELOPMENT_ROADMAP.md), [tests](QA_TEST_PLAN.md).
