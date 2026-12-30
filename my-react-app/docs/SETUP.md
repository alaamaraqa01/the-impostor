# Setup

- Database, voice, environment variables: [`SUPABASE_SETUP.md`](../SUPABASE_SETUP.md)
- Testing: [`QA_TEST_PLAN.md`](../QA_TEST_PLAN.md)

For local voice chat, put `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` in `.env` and restart `pnpm dev`.
The API secret must never go in a `VITE_` variable.

Share `/?join=ROOMCODE` to invite players. The home screen reads the code and asks for a name.
