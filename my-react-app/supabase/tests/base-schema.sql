-- TEST ONLY. Never run this in Supabase.
-- Reconstruction of the live base tables (columns confirmed by probe; types/keys/policies assumed)
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
GRANT EXECUTE ON FUNCTION auth.uid() TO PUBLIC;
CREATE PUBLICATION supabase_realtime;
CREATE TABLE rooms(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text UNIQUE NOT NULL, host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','playing','finished')), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE players(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, display_name text NOT NULL, is_ready boolean NOT NULL DEFAULT false, joined_at timestamptz NOT NULL DEFAULT now(), UNIQUE(room_id,user_id));
CREATE TABLE game_sessions(room_id uuid PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE, impostor_user_id uuid NOT NULL, secret_word text NOT NULL, current_round smallint NOT NULL DEFAULT 1, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','finished')), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE game_player_states(room_id uuid REFERENCES rooms(id) ON DELETE CASCADE, user_id uuid, has_seen_role boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(room_id,user_id));
CREATE TABLE game_questions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, round_number smallint NOT NULL, asker_user_id uuid NOT NULL, target_user_id uuid NOT NULL, is_done boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(room_id,round_number,asker_user_id));
CREATE TABLE game_live_state(room_id uuid PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE, phase text NOT NULL CHECK (phase IN ('role-reveal','discussion','voting-1','round2-selection','voting-2','host-decision','round3-selection','voting-3','impostor-guess','results')), current_round smallint NOT NULL DEFAULT 1, current_question_id uuid, current_asker_user_id uuid, current_target_user_id uuid, turn_started_at timestamptz, turn_duration_seconds integer NOT NULL DEFAULT 60, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE game_votes(room_id uuid REFERENCES rooms(id) ON DELETE CASCADE, voter_user_id uuid, suspect_user_id uuid NOT NULL, round_number smallint NOT NULL CHECK (round_number BETWEEN 1 AND 3), created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), PRIMARY KEY(room_id,voter_user_id,round_number));
CREATE TABLE game_impostor_guesses(room_id uuid PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE, impostor_user_id uuid NOT NULL, selected_word text NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE game_words(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, word text UNIQUE NOT NULL, is_active boolean DEFAULT true);
CREATE TABLE round2_selections(room_id uuid REFERENCES rooms(id) ON DELETE CASCADE, asker_user_id uuid, target_user_id uuid NOT NULL, updated_at timestamptz DEFAULT now(), PRIMARY KEY(room_id,asker_user_id));
INSERT INTO game_words(word) SELECT 'Word'||g FROM generate_series(1,30) g;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY; ALTER TABLE players ENABLE ROW LEVEL SECURITY; ALTER TABLE game_live_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY; ALTER TABLE game_player_states ENABLE ROW LEVEL SECURITY; ALTER TABLE game_questions ENABLE ROW LEVEL SECURITY; ALTER TABLE game_votes ENABLE ROW LEVEL SECURITY; ALTER TABLE game_impostor_guesses ENABLE ROW LEVEL SECURITY; ALTER TABLE game_words ENABLE ROW LEVEL SECURITY; ALTER TABLE round2_selections ENABLE ROW LEVEL SECURITY;
CREATE POLICY r_sel ON rooms FOR SELECT TO authenticated USING (true);
CREATE POLICY r_ins ON rooms FOR INSERT TO authenticated WITH CHECK (host_id=auth.uid());
CREATE POLICY r_upd ON rooms FOR UPDATE TO authenticated USING (host_id=auth.uid());
CREATE POLICY r_del ON rooms FOR DELETE TO authenticated USING (host_id=auth.uid());
CREATE POLICY p_sel ON players FOR SELECT TO authenticated USING (true);
CREATE POLICY p_ins ON players FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid());
CREATE POLICY p_upd ON players FOR UPDATE TO authenticated USING (user_id=auth.uid());
CREATE POLICY p_del ON players FOR DELETE TO authenticated USING (user_id=auth.uid());
CREATE POLICY l_sel ON game_live_state FOR SELECT TO authenticated USING (true);
GRANT SELECT,INSERT,UPDATE,DELETE ON rooms, players TO authenticated; GRANT SELECT ON game_live_state TO authenticated;
ALTER PUBLICATION supabase_realtime ADD TABLE rooms, players, game_live_state;
CREATE FUNCTION get_impostor_word_options(p_room_id uuid) RETURNS TABLE(option_word text) LANGUAGE sql SECURITY DEFINER AS $$ SELECT word FROM game_words LIMIT 4 $$;
-- The live database fills game_player_states from a trigger that was in no script; every match start failed on it
-- (seen live on 2026-12-29 as 23505 game_player_states_pkey). The body here is a stand-in with the same effect.
CREATE FUNCTION legacy_create_player_states() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN
  INSERT INTO public.game_player_states(room_id, user_id) SELECT NEW.room_id, user_id FROM public.players WHERE room_id = NEW.room_id; RETURN NEW; END $$;
CREATE TRIGGER legacy_player_states AFTER INSERT ON game_sessions FOR EACH ROW EXECUTE FUNCTION legacy_create_player_states();
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER touch_votes BEFORE UPDATE ON game_votes FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Confirmed on the live project: an older helper with another parameter name. Policies depend on it, so it
-- can neither be replaced in place nor dropped on its own.
CREATE FUNCTION public.is_room_member(_room_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
  $$ SELECT EXISTS (SELECT 1 FROM public.players WHERE room_id = _room_id AND user_id = auth.uid()) $$;
CREATE POLICY old_member_read ON public.rooms FOR SELECT USING (public.is_room_member(id));
CREATE POLICY old_member_read ON public.players FOR SELECT USING (public.is_room_member(room_id));
-- Not known to exist live: another feature whose policy uses the same helper. The setup must keep it.
CREATE TABLE other_feature(room_id uuid); ALTER TABLE other_feature ENABLE ROW LEVEL SECURITY; GRANT SELECT ON other_feature TO authenticated;
CREATE POLICY "Members only" ON other_feature FOR SELECT TO authenticated USING (public.is_room_member(room_id));
