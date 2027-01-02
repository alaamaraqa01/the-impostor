-- READ-ONLY. Every row should say PASS.
WITH secret_tables(t) AS (VALUES ('mafia_players'), ('mafia_night_actions'), ('mafia_votes'), ('mafia_presence'), ('mafia_history')),
public_tables(t) AS (VALUES ('mafia_settings'), ('mafia_matches')),
checks(check_name, ok) AS (
  SELECT 'RLS on: ' || t, COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.' || t)), false)
    FROM (SELECT t FROM secret_tables UNION ALL SELECT t FROM public_tables) a
  UNION ALL
  SELECT 'Hidden from players: ' || t, NOT has_table_privilege('authenticated', 'public.' || t, 'SELECT, INSERT, UPDATE, DELETE') FROM secret_tables
  UNION ALL
  SELECT 'Read-only for players: ' || t, has_table_privilege('authenticated', 'public.' || t, 'SELECT')
     AND NOT has_table_privilege('authenticated', 'public.' || t, 'INSERT, UPDATE, DELETE') FROM public_tables
  UNION ALL
  SELECT 'Realtime publishes: ' || t, EXISTS (SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) FROM public_tables
  UNION ALL
  SELECT 'Realtime does not publish secrets', NOT EXISTS (SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename IN (SELECT t FROM secret_tables))
  UNION ALL
  SELECT 'Players can run: ' || f, COALESCE((SELECT bool_and(has_function_privilege('authenticated', oid, 'EXECUTE')) FROM pg_proc
     WHERE pronamespace = 'public'::regnamespace AND proname = f), false)
    FROM unnest(ARRAY['mafia_create_room', 'mafia_save_settings', 'mafia_start', 'mafia_back_to_lobby', 'mafia_leave', 'mafia_claim_host',
      'mafia_confirm_role', 'mafia_night_action', 'mafia_vote', 'mafia_get_state', 'mafia_add_time', 'mafia_done_talking', 'can_join_voice']) f
  UNION ALL
  SELECT 'Players can run nothing else of Mafia', (SELECT count(*) = 12 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
     AND proname LIKE 'mafia\_%' AND has_function_privilege('authenticated', oid, 'EXECUTE'))
  UNION ALL
  SELECT 'Signed-out visitors can run nothing of Mafia', NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
     AND proname LIKE 'mafia\_%' AND has_function_privilege('anon', oid, 'EXECUTE'))
  UNION ALL
  SELECT 'Guard is on: ' || g, EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = g AND tgenabled <> 'D')
    FROM unnest(ARRAY['mafia_guard_room', 'mafia_guard_seat', 'mafia_guard_reaction']) g
  UNION ALL
  SELECT 'Rooms accept the Mafia mode', EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.rooms'::regclass
     AND conname = 'rooms_game_mode_check' AND pg_get_constraintdef(oid) LIKE '%mafia%')
)
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS result, check_name FROM checks ORDER BY ok, check_name;
