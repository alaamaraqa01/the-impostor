-- New columns, limits and tables. Existing data stays. File 07 sets who may read them.

ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS game_mode text NOT NULL DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS max_players integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS impostor_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS games_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS current_game_number integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS session_complete boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS discussion_seconds integer NOT NULL DEFAULT 180,
  ADD COLUMN IF NOT EXISTS voting_seconds integer NOT NULL DEFAULT 45;

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_game_mode_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_game_mode_check
  CHECK (game_mode IN ('online', 'local', 'pass_play', 'mafia'));

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_max_players_check;
-- Rooms made when 30 seats were allowed are lowered to the new limit. Nobody is removed from them.
UPDATE public.rooms SET max_players = 20, impostor_count = LEAST(impostor_count, 18) WHERE max_players > 20;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_max_players_check
  CHECK (max_players BETWEEN 3 AND 20);

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_impostor_count_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_impostor_count_check
  CHECK (impostor_count >= 1);

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_games_count_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_games_count_check
  CHECK (games_count BETWEEN 1 AND 10);

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_discussion_seconds_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_discussion_seconds_check
  CHECK (discussion_seconds BETWEEN 30 AND 600);

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_voting_seconds_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_voting_seconds_check
  CHECK (voting_seconds BETWEEN 15 AND 180);

ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS character_id text NOT NULL DEFAULT 'mask';

ALTER TABLE public.game_sessions
  ADD COLUMN IF NOT EXISTS impostor_user_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  ADD COLUMN IF NOT EXISTS game_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS winner text,
  -- The words offered to the impostor, fixed once per match. Private.
  ADD COLUMN IF NOT EXISTS word_options text[];

-- Existing rows are not re-checked (NOT VALID); new names must be 2-20 characters.
ALTER TABLE public.players DROP CONSTRAINT IF EXISTS players_display_name_length;
ALTER TABLE public.players ADD CONSTRAINT players_display_name_length
  CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 20) NOT VALID;

CREATE TABLE IF NOT EXISTS public.room_used_words (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  word text NOT NULL,
  used_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, word)
);

CREATE TABLE IF NOT EXISTS public.game_vote_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  game_number integer NOT NULL,
  round_number smallint NOT NULL,
  voter_user_id uuid NOT NULL,
  suspect_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_match_scores (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  game_number integer NOT NULL,
  user_id uuid NOT NULL,
  display_name text NOT NULL,
  points integer NOT NULL DEFAULT 0,
  breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (room_id, game_number, user_id)
);

CREATE TABLE IF NOT EXISTS public.game_match_outcomes (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  game_number integer NOT NULL,
  secret_word text NOT NULL,
  impostor_user_ids uuid[] NOT NULL,
  impostor_names text,
  impostor_guess text,
  guess_correct boolean,
  winner text,
  finished_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, game_number)
);

CREATE TABLE IF NOT EXISTS public.round3_selections (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  asker_user_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, asker_user_id)
);

CREATE TABLE IF NOT EXISTS public.game_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  emoji text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
