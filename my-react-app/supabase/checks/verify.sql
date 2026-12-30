-- READ-ONLY. Every row should say PASS.
WITH private_tables(t) AS (VALUES
  ('game_sessions'), ('game_player_states'), ('game_questions'), ('game_votes'), ('game_impostor_guesses'),
  ('game_words'), ('round2_selections'), ('round3_selections'), ('room_used_words'), ('game_vote_history')),
readable_tables(t) AS (VALUES
  ('rooms'), ('players'), ('game_live_state'), ('game_reactions'), ('game_match_scores'), ('game_match_outcomes')),
checks(check_name, ok) AS (
  SELECT 'RLS on: ' || t, COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.' || t)), false)
    FROM (SELECT t FROM private_tables UNION ALL SELECT t FROM readable_tables) a
  UNION ALL
  SELECT 'Hidden from players: ' || t, NOT has_table_privilege('authenticated', 'public.' || t, 'SELECT, INSERT, UPDATE, DELETE')
    FROM private_tables
  UNION ALL
  SELECT 'Read-only for players: ' || t, has_table_privilege('authenticated', 'public.' || t, 'SELECT')
     AND NOT has_table_privilege('authenticated', 'public.' || t, 'INSERT, UPDATE, DELETE') FROM readable_tables
  UNION ALL
  SELECT 'Exactly one version of: ' || f, (SELECT count(*) = 1 FROM pg_proc
       WHERE pronamespace = 'public'::regnamespace AND proname = f)
    FROM unnest(ARRAY['create_configured_room', 'join_room', 'leave_room', 'start_game', 'start_next_game', 'submit_vote',
      'finalize_voting_timeout', 'submit_impostor_guess', 'get_impostor_word_options', 'server_now']) f
  UNION ALL
  SELECT 'Players cannot run: ' || p.proname, NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
    FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('is_impostor_in_room', 'finish_match', 'reset_match_state', 'pick_secret_word', 'begin_match',
       'start_phase_clock', 'complete_voting_round')
  UNION ALL
  SELECT 'Rooms hold at most 20 players', EXISTS (SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.rooms'::regclass AND conname = 'rooms_max_players_check' AND pg_get_constraintdef(oid) LIKE '%<= 20%')
  UNION ALL
  SELECT 'The 20 characters are accepted', EXISTS (SELECT 1 FROM pg_proc
     WHERE pronamespace = 'public'::regnamespace AND proname = 'set_player_character' AND prosrc LIKE '%''ember''%')
  UNION ALL
  SELECT 'Signed-out visitors cannot run game functions', NOT EXISTS (SELECT 1 FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('join_room', 'start_game', 'play_again', 'submit_vote')
       AND has_function_privilege('anon', p.oid, 'EXECUTE'))
  UNION ALL
  SELECT 'One Round 2 choice per player', EXISTS (SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.round2_selections'::regclass AND contype IN ('p', 'u')
       AND pg_get_constraintdef(oid) ~ '\(room_id, asker_user_id\)|\(asker_user_id, room_id\)')
  UNION ALL
  SELECT 'Old access rules are gone', (SELECT count(*) FROM pg_policies WHERE schemaname = 'public'
     AND tablename IN (SELECT t FROM private_tables UNION ALL SELECT t FROM readable_tables)) = 6
  UNION ALL
  SELECT 'Realtime publishes: ' || t, EXISTS (SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t)
    FROM unnest(ARRAY['rooms', 'players', 'game_live_state', 'game_reactions']) t
  UNION ALL
  SELECT 'Realtime does not publish secrets', NOT EXISTS (SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename IN (SELECT t FROM private_tables))
  UNION ALL
  SELECT 'Latest setup applied', to_regprocedure('public.expire_phase(uuid)') IS NOT NULL
     AND to_regprocedure('public.after_round1_ready(uuid)') IS NULL
  UNION ALL
  SELECT 'New asking rules for Rounds 2 and 3', COALESCE((SELECT bool_and(prosrc !~ 'q\.target_user_id = p_player_id' AND (proname = 'round2_options' OR prosrc !~ 'game_questions'))
     FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname IN ('round2_options', 'round3_options')), false)
  UNION ALL
  SELECT 'No old trigger fills the match tables', NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
    WHERE c.relnamespace = 'public'::regnamespace AND NOT g.tgisinternal AND g.tgenabled <> 'D' AND (g.tgtype & 2) = 0
      AND c.relname IN ('rooms', 'players', 'game_live_state', 'game_sessions', 'game_player_states', 'game_questions', 'game_votes'))
  UNION ALL
  SELECT 'At least 6 active secret words', (SELECT count(*) >= 6 FROM public.game_words WHERE COALESCE(is_active, true))
)
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS result, check_name FROM checks ORDER BY ok, check_name;
