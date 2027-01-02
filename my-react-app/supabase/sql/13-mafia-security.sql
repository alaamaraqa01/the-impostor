-- MAFIA: closes everything, then opens only what the app needs.

DO $$
DECLARE t text; f record;
BEGIN
  FOREACH t IN ARRAY ARRAY['mafia_settings', 'mafia_matches', 'mafia_players', 'mafia_night_actions', 'mafia_votes',
                           'mafia_presence', 'mafia_history'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
  FOR f IN SELECT oid::regprocedure AS sig, proname FROM pg_proc
           WHERE pronamespace = 'public'::regnamespace AND (proname LIKE 'mafia\_%' OR proname = 'can_join_voice') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    IF f.proname IN ('can_join_voice', 'mafia_create_room', 'mafia_save_settings', 'mafia_start', 'mafia_back_to_lobby', 'mafia_leave',
                     'mafia_claim_host', 'mafia_confirm_role', 'mafia_night_action', 'mafia_vote', 'mafia_get_state',
                     'mafia_add_time', 'mafia_done_talking') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
    END IF;
  END LOOP;
END $$;

-- Two tables are readable by the members of the room. The other five hold secrets and have no policy and no grant:
-- mafia_get_state is the only way to them, and it answers each player differently.
GRANT SELECT ON public.mafia_settings, public.mafia_matches TO authenticated;
DROP POLICY IF EXISTS mafia_settings_member_select ON public.mafia_settings;
CREATE POLICY mafia_settings_member_select ON public.mafia_settings
  FOR SELECT TO authenticated USING (public.is_room_member(room_id));
DROP POLICY IF EXISTS mafia_matches_member_select ON public.mafia_matches;
CREATE POLICY mafia_matches_member_select ON public.mafia_matches
  FOR SELECT TO authenticated USING (public.is_room_member(room_id));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['mafia_settings', 'mafia_matches'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                   WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
