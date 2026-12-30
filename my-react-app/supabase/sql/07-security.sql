-- Locks the tables and functions down, then sets up Realtime.
-- File 01 saved and removed the old policies on the game tables.

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'rooms', 'players', 'game_live_state', 'game_sessions', 'game_player_states', 'game_questions',
    'game_votes', 'game_impostor_guesses', 'game_words', 'round2_selections', 'round3_selections',
    'room_used_words', 'game_vote_history', 'game_match_scores', 'game_match_outcomes', 'game_reactions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- Read-only access for members. Every write goes through a checked function.
GRANT SELECT ON public.rooms, public.players, public.game_live_state, public.game_reactions,
  public.game_match_scores, public.game_match_outcomes TO authenticated;

CREATE POLICY rooms_member_select ON public.rooms
  FOR SELECT TO authenticated USING (public.is_room_member(id));
CREATE POLICY players_member_select ON public.players
  FOR SELECT TO authenticated USING (public.is_room_member(room_id));
CREATE POLICY game_live_state_member_select ON public.game_live_state
  FOR SELECT TO authenticated USING (public.is_room_member(room_id));
CREATE POLICY game_reactions_member_select ON public.game_reactions
  FOR SELECT TO authenticated USING (public.is_room_member(room_id));
CREATE POLICY game_match_outcomes_member_select ON public.game_match_outcomes
  FOR SELECT TO authenticated USING (public.is_room_member(room_id));
-- Scores reveal the impostor (only normal players collect round entries), so they
-- stay hidden until that game has an outcome.
CREATE POLICY game_match_scores_finished_select ON public.game_match_scores
  FOR SELECT TO authenticated USING (
    public.is_room_member(room_id)
    AND EXISTS (SELECT 1 FROM public.game_match_outcomes o
                WHERE o.room_id = game_match_scores.room_id AND o.game_number = game_match_scores.game_number)
  );
-- No policy and no grant on: game_sessions, game_player_states, game_questions, game_votes,
-- game_impostor_guesses, game_words, round2_selections, round3_selections, room_used_words,
-- game_vote_history. They hold secrets and are reachable only through functions.

-- Functions. PostgreSQL lets everyone run a new function by default, so close all of
-- this game's functions first, then open only the ones the app calls.
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, g.callable FROM pg_proc p JOIN impostor_backup.game_functions g ON g.name = p.proname
           WHERE p.pronamespace = 'public'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    IF f.callable THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
    END IF;
  END LOOP;
END $$;

-- Put back the policies of other tables that file 01 held.
DO $$
DECLARE v_definition text;
BEGIN
  FOR v_definition IN DELETE FROM impostor_backup.held_policies RETURNING definition LOOP
    EXECUTE v_definition;
  END LOOP;
END $$;

-- Realtime. Only tables without secrets are published.
ALTER TABLE public.rooms REPLICA IDENTITY FULL;
ALTER TABLE public.players REPLICA IDENTITY FULL;
ALTER TABLE public.game_live_state REPLICA IDENTITY FULL;
ALTER TABLE public.game_reactions REPLICA IDENTITY FULL;
DO $$
DECLARE t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
  FOREACH t IN ARRAY ARRAY['rooms', 'players', 'game_live_state', 'game_reactions'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                   WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
