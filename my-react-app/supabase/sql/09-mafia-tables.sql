-- MAFIA: its own tables, next to the Impostor's. Deletes no rows and changes nothing in the other three modes.

DO $$
BEGIN
  IF to_regprocedure('public.expire_phase(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Run supabase/setup.sql instead: it contains the rooms that Mafia builds on, and Mafia itself.';
  END IF;
END $$;

-- Running this again replaces the functions, whatever their parameters were.
DROP TRIGGER IF EXISTS mafia_guard_room ON public.rooms;
DROP TRIGGER IF EXISTS mafia_guard_seat ON public.players;
DROP TRIGGER IF EXISTS mafia_guard_reaction ON public.game_reactions;
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT oid::regprocedure AS sig FROM pg_proc
           WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'mafia\_%' LOOP
    EXECUTE format('DROP FUNCTION %s', f.sig);
  END LOOP;
END $$;

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_game_mode_check;
ALTER TABLE public.rooms ADD CONSTRAINT rooms_game_mode_check
  CHECK (game_mode IN ('online', 'local', 'pass_play', 'mafia'));

-- What the host chose. Everybody in the room may read it.
CREATE TABLE IF NOT EXISTS public.mafia_settings (
  room_id uuid PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  mafia_count smallint NOT NULL CHECK (mafia_count BETWEEN 1 AND 9),
  doctor_count smallint NOT NULL CHECK (doctor_count BETWEEN 0 AND 5),
  investigator_count smallint NOT NULL CHECK (investigator_count BETWEEN 0 AND 5),
  citizen_count smallint NOT NULL CHECK (citizen_count BETWEEN 0 AND 19),
  discussion_seconds smallint NOT NULL CHECK (discussion_seconds BETWEEN 30 AND 600),
  voting_seconds smallint NOT NULL CHECK (voting_seconds BETWEEN 15 AND 180),
  night_seconds smallint NOT NULL CHECK (night_seconds BETWEEN 10 AND 90),
  revote_seconds smallint NOT NULL CHECK (revote_seconds BETWEEN 10 AND 120),
  reveal_role boolean NOT NULL,
  doctor_self boolean NOT NULL,
  doctor_repeat boolean NOT NULL,
  tie_rule text NOT NULL CHECK (tie_rule IN ('random', 'nobody')),
  CHECK (mafia_count + doctor_count + investigator_count + citizen_count BETWEEN 4 AND 20),
  -- Otherwise the Mafia would have won before the game begins.
  CHECK (mafia_count < doctor_count + investigator_count + citizen_count)
);

-- The running match. Published to everybody in the room, so NOTHING secret may ever be stored here.
CREATE TABLE IF NOT EXISTS public.mafia_matches (
  room_id uuid PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  match_number integer NOT NULL DEFAULT 1,
  phase text NOT NULL CHECK (phase IN (
    'role-reveal', 'night-close', 'mafia-meet', 'mafia-pick', 'mafia-close', 'doctor-pick', 'doctor-close',
    'investigator-pick', 'investigator-close', 'night-result', 'discussion', 'voting', 'vote-result',
    'revote-talk', 'revoting', 'results')),
  round smallint NOT NULL DEFAULT 0,
  phase_started_at timestamptz NOT NULL DEFAULT now(),
  phase_ends_at timestamptz,
  candidates uuid[],
  event jsonb,
  winner text CHECK (winner IN ('mafia', 'citizens')),
  version bigint NOT NULL DEFAULT 1
);

-- In the running discussion: who is done talking, and who has used their extra time. Everybody may see both.
ALTER TABLE public.mafia_matches
  ADD COLUMN IF NOT EXISTS done uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS extended uuid[] NOT NULL DEFAULT '{}';

-- SECRET: who is what. Rows stay when somebody dies or leaves, so the results are complete.
CREATE TABLE IF NOT EXISTS public.mafia_players (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  seat smallint NOT NULL,
  display_name text NOT NULL,
  character_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('mafia', 'doctor', 'investigator', 'citizen')),
  confirmed boolean NOT NULL DEFAULT false,
  alive boolean NOT NULL DEFAULT true,
  died_round smallint,
  died_by text CHECK (died_by IN ('vote', 'night', 'left')),
  PRIMARY KEY (room_id, user_id)
);

-- SECRET: Mafia targets, protections and investigations.
CREATE TABLE IF NOT EXISTS public.mafia_night_actions (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  round smallint NOT NULL,
  actor_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('kill', 'protect', 'investigate')),
  target_id uuid NOT NULL,
  -- investigate: the target is Mafia. protect: it saved a life.
  result boolean,
  PRIMARY KEY (room_id, round, actor_id)
);

-- SECRET: who voted for whom. The key is what makes a second vote impossible.
CREATE TABLE IF NOT EXISTS public.mafia_votes (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  round smallint NOT NULL,
  ballot smallint NOT NULL CHECK (ballot IN (1, 2)),
  voter_id uuid NOT NULL,
  target_id uuid NOT NULL,
  automatic boolean NOT NULL DEFAULT false,
  PRIMARY KEY (room_id, round, ballot, voter_id),
  CHECK (voter_id <> target_id)
);

-- When each device last asked for news. Shows who is connected.
CREATE TABLE IF NOT EXISTS public.mafia_presence (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

-- Finished matches of this room.
CREATE TABLE IF NOT EXISTS public.mafia_history (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  match_number integer NOT NULL,
  winner text NOT NULL,
  rounds smallint NOT NULL,
  players jsonb NOT NULL,
  finished_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, match_number)
);
