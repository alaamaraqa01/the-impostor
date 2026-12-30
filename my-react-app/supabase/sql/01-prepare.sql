-- Saves the current definitions, then clears what would block the game: old keys, checks, links and triggers.
-- Drops no tables. Deletes no rows, except repeated leftovers that block a corrected key; those go to the backup.

-- Backup. Not reachable from the browser: no grants, and not an exposed schema.
CREATE SCHEMA IF NOT EXISTS impostor_backup;
REVOKE ALL ON SCHEMA impostor_backup FROM PUBLIC;
CREATE TABLE IF NOT EXISTS impostor_backup.definitions (
  saved_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL,
  name text NOT NULL,
  definition text NOT NULL
);

INSERT INTO impostor_backup.definitions(kind, name, definition)
SELECT 'function', p.oid::regprocedure::text, pg_get_functiondef(p.oid)
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
  AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e');

INSERT INTO impostor_backup.definitions(kind, name, definition)
SELECT 'policy', tablename || '.' || policyname, to_jsonb(p)::text
FROM pg_policies p WHERE schemaname = 'public';

INSERT INTO impostor_backup.definitions(kind, name, definition)
SELECT 'constraint', conrelid::regclass || '.' || conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE connamespace = 'public'::regnamespace;

SELECT set_config('impostor.report', '', false);

-- Unique keys. A key narrower than the rows a match needs makes the match fail half-way, for example one
-- Round 2 choice per room instead of one per player. Such keys are replaced; wide enough ones stay.
DO $$
DECLARE k record; i record; v_same text; v_moved integer;
BEGIN
  FOR k IN SELECT * FROM (VALUES
    ('game_sessions', ARRAY['room_id']),
    ('game_live_state', ARRAY['room_id']),
    ('game_impostor_guesses', ARRAY['room_id']),
    ('game_player_states', ARRAY['room_id', 'user_id']),
    ('round2_selections', ARRAY['room_id', 'asker_user_id']),
    ('game_votes', ARRAY['room_id', 'voter_user_id', 'round_number']),
    ('game_questions', ARRAY['room_id', 'round_number', 'asker_user_id'])) v(tbl, needed)
  LOOP
    FOR i IN
      SELECT c.relname AS name, con.conname, x.indisprimary, pg_get_indexdef(x.indexrelid) AS def, a.cols
      FROM pg_index x
      JOIN pg_class c ON c.oid = x.indexrelid
      LEFT JOIN pg_constraint con ON con.conindid = x.indexrelid AND con.contype IN ('p', 'u')
      CROSS JOIN LATERAL (SELECT array_agg(t.attname::text ORDER BY u.n) AS cols
        FROM unnest(x.indkey::smallint[]) WITH ORDINALITY u(num, n)
        JOIN pg_attribute t ON t.attrelid = x.indrelid AND t.attnum = u.num
        WHERE u.n <= x.indnkeyatts) a
      WHERE x.indrelid = format('public.%I', k.tbl)::regclass AND x.indisunique
        AND x.indpred IS NULL AND x.indexprs IS NULL
        AND NOT a.cols @> k.needed AND NOT 'id' = ANY (a.cols)
    LOOP
      INSERT INTO impostor_backup.definitions(kind, name, definition) VALUES ('index', k.tbl || '.' || i.name, i.def);
      IF i.conname IS NULL THEN
        EXECUTE format('DROP INDEX public.%I', i.name);
      ELSE
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', k.tbl, i.conname);
      END IF;
      IF i.indisprimary THEN
        -- Repeated leftovers would block the new key: keep the latest row and move the older ones to the backup.
        SELECT string_agg(format('a.%1$I = b.%1$I', col), ' AND ') INTO v_same FROM unnest(k.needed) col;
        EXECUTE format('WITH moved AS (DELETE FROM public.%1$I a USING public.%1$I b WHERE a.ctid < b.ctid AND %2$s RETURNING a.*)
          INSERT INTO impostor_backup.definitions(kind, name, definition) SELECT DISTINCT ''row'', %1$L, to_jsonb(moved)::text FROM moved', k.tbl, v_same);
        GET DIAGNOSTICS v_moved = ROW_COUNT;
        IF v_moved > 0 THEN
          PERFORM set_config('impostor.report', current_setting('impostor.report') || format('Moved %s repeated rows of %s to the backup', v_moved, k.tbl) || E'\n', false);
        END IF;
        EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I PRIMARY KEY (%s)', k.tbl, i.name, array_to_string(k.needed, ', '));
      END IF;
      PERFORM set_config('impostor.report', current_setting('impostor.report') || format('Replaced old key %s.%s (%s)', k.tbl, i.name, array_to_string(i.cols, ', ')) || E'\n', false);
    END LOOP;
  END LOOP;
END $$;

-- CHECK limits on these columns: old ones may not know the final vote (phase voting-final, vote round 4) or Round 3.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT con.conrelid::regclass AS tbl, con.conname
    FROM pg_constraint con
    JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = ANY (con.conkey)
    WHERE con.contype = 'c' AND array_length(con.conkey, 1) = 1
      AND (con.conrelid, a.attname) IN (
        ('public.rooms'::regclass, 'status'),
        ('public.game_live_state'::regclass, 'phase'),
        ('public.game_live_state'::regclass, 'current_round'),
        ('public.game_sessions'::regclass, 'status'),
        ('public.game_sessions'::regclass, 'current_round'),
        ('public.game_sessions'::regclass, 'winner'),
        ('public.game_questions'::regclass, 'round_number'),
        ('public.game_votes'::regclass, 'round_number'))
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', c.tbl, c.conname);
  END LOOP;
END $$;

-- NOT VALID: existing rows are not re-checked.
ALTER TABLE public.rooms ADD CONSTRAINT rooms_status_check
  CHECK (status IN ('waiting', 'playing', 'finished')) NOT VALID;
ALTER TABLE public.game_live_state ADD CONSTRAINT game_live_state_phase_check CHECK (phase IN (
  'role-reveal', 'discussion', 'voting-1', 'round2-selection', 'voting-2', 'host-decision',
  'round3-selection', 'voting-3', 'voting-final', 'impostor-guess', 'results')) NOT VALID;
ALTER TABLE public.game_live_state ADD CONSTRAINT game_live_state_current_round_check
  CHECK (current_round BETWEEN 1 AND 3) NOT VALID;
ALTER TABLE public.game_sessions ADD CONSTRAINT game_sessions_status_check
  CHECK (status IN ('active', 'finished')) NOT VALID;
ALTER TABLE public.game_sessions ADD CONSTRAINT game_sessions_current_round_check
  CHECK (current_round BETWEEN 1 AND 3) NOT VALID;
ALTER TABLE public.game_questions ADD CONSTRAINT game_questions_round_number_check
  CHECK (round_number BETWEEN 1 AND 3) NOT VALID;
ALTER TABLE public.game_votes ADD CONSTRAINT game_votes_round_number_check
  CHECK (round_number BETWEEN 1 AND 4) NOT VALID;

-- Pass & Play seats are people without an account, so game rows cannot require auth.users.
--    rooms.host_id keeps its link: a host is always a signed-in user.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
    WHERE contype = 'f' AND confrelid = 'auth.users'::regclass
      AND conrelid IN (
        'public.players'::regclass, 'public.game_sessions'::regclass, 'public.game_questions'::regclass,
        'public.game_votes'::regclass, 'public.game_player_states'::regclass, 'public.game_live_state'::regclass,
        'public.game_impostor_guesses'::regclass, 'public.round2_selections'::regclass)
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', c.tbl, c.conname);
  END LOOP;
END $$;

-- Switch off old triggers with side effects on the match tables. Every AFTER trigger qualifies. BEFORE triggers
--    stay unless they write to other tables, so plain "set updated_at" triggers keep working.
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT g.tgname, c.relname, p.proname, pg_get_triggerdef(g.oid) AS def, pg_get_functiondef(p.oid) AS body
    FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid JOIN pg_proc p ON p.oid = g.tgfoid
    WHERE c.relnamespace = 'public'::regnamespace AND NOT g.tgisinternal AND g.tgenabled <> 'D'
      AND c.relname IN ('rooms', 'players', 'game_live_state', 'game_sessions', 'game_player_states', 'game_questions',
        'game_votes', 'game_impostor_guesses', 'round2_selections', 'round3_selections', 'room_used_words',
        'game_vote_history', 'game_match_scores', 'game_match_outcomes', 'game_reactions')
      AND ((g.tgtype & 2) = 0 OR p.prosrc ~* '\m(insert\s+into|update\s+\S+\s+set|delete\s+from|perform)\M')
  LOOP
    INSERT INTO impostor_backup.definitions(kind, name, definition)
    VALUES ('trigger', t.relname || '.' || t.tgname, t.def || E';\n\n' || t.body);
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER %I', t.relname, t.tgname);
    PERFORM set_config('impostor.report', current_setting('impostor.report') || format('Switched off old trigger %s.%s (%s)', t.relname, t.tgname, t.proname) || E'\n', false);
  END LOOP;
END $$;

-- Every function of the game: true = the app may call it, false = internal. File 07 sets the permissions from this list.
CREATE TABLE IF NOT EXISTS impostor_backup.game_functions (name text PRIMARY KEY, callable boolean NOT NULL);
TRUNCATE impostor_backup.game_functions;
INSERT INTO impostor_backup.game_functions
SELECT unnest(ARRAY[
  'create_configured_room', 'update_room_settings', 'update_room_timers', 'join_room', 'leave_room',
  'remove_player', 'cancel_room', 'set_ready', 'set_player_character', 'add_pass_play_player',
  'remove_pass_play_player', 'rename_pass_play_player', 'reorder_pass_play_players', 'start_game',
  'start_next_game', 'play_again', 'get_my_game_state', 'confirm_my_role_seen', 'advance_shared_discussion',
  'get_round2_candidates', 'get_round2_status', 'get_round2_current_selection', 'save_round2_selection',
  'confirm_round2_selection', 'get_round3_candidates', 'save_round3_selection', 'confirm_round3_selection',
  'finalize_selection_timeout', 'finalize_voting_timeout', 'decide_round3', 'get_voting_status',
  'get_my_voting_choice', 'submit_vote', 'get_impostor_guess_state', 'get_impostor_word_options',
  'submit_impostor_guess', 'get_game_results', 'get_session_results', 'send_reaction', 'can_join_voice',
  'server_now', 'is_room_member', 'expire_phase', 'get_round_questions'
]), true
UNION ALL
SELECT unnest(ARRAY[
  'resolve_actor', 'is_impostor_in_room', 'pick_secret_word', 'voting_round_number', 'stage_points',
  'start_phase_clock', 'begin_selection_turn', 'begin_shared_discussion', 'begin_voting', 'begin_match',
  'complete_voting_round', 'score_voting_round', 'finish_match', 'reset_match_state',
  'lock_room', 'round2_options',
  'round3_options', 'resolve_departure', 'ensure_word_options', 'cleanup_stale_rooms',
  -- Leftovers from the first turn-based version. Dropped below and not created again.
  'finish_my_turn', 'begin_discussion_turn', 'advance_after_discussion', 'after_round1_ready'
]), false;

-- Remove every old policy on the game tables. Policies are OR-ed together, so one leftover "allow all"
-- policy would defeat the new ones. Until file 07 runs, players can read nothing directly.
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT tablename, policyname FROM pg_policies
           WHERE schemaname = 'public' AND tablename IN (
             'rooms', 'players', 'game_live_state', 'game_sessions', 'game_player_states', 'game_questions',
             'game_votes', 'game_impostor_guesses', 'game_words', 'round2_selections', 'round3_selections',
             'room_used_words', 'game_vote_history', 'game_match_scores', 'game_match_outcomes', 'game_reactions') LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

-- Other tables may have policies that use a game function. Hold them here; file 07 puts them back.
CREATE TABLE IF NOT EXISTS impostor_backup.held_policies (definition text NOT NULL);
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT v.* FROM pg_policies v
    JOIN pg_policy o ON o.polname = v.policyname AND o.polrelid = format('%I.%I', v.schemaname, v.tablename)::regclass
    WHERE EXISTS (
      SELECT 1 FROM pg_depend d JOIN pg_proc f ON f.oid = d.refobjid
      WHERE d.classid = 'pg_policy'::regclass AND d.objid = o.oid AND d.refclassid = 'pg_proc'::regclass
        AND f.pronamespace = 'public'::regnamespace AND f.proname IN (SELECT name FROM impostor_backup.game_functions))
  LOOP
    INSERT INTO impostor_backup.held_policies VALUES (format('CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s',
      p.policyname, p.schemaname, p.tablename, p.permissive, p.cmd, (SELECT string_agg(quote_ident(role), ', ') FROM unnest(p.roles) role))
      || COALESCE(' USING (' || p.qual || ')', '') || COALESCE(' WITH CHECK (' || p.with_check || ')', ''));
    EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;

-- Drop every version of the game's functions. PostgreSQL cannot rename a parameter or change a result in place,
-- and older versions used other names. Files 03 to 06 create them again.
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN impostor_backup.game_functions g ON g.name = p.proname
           WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' LOOP
    EXECUTE format('DROP FUNCTION %s', f.sig);
  END LOOP;
END $$;
