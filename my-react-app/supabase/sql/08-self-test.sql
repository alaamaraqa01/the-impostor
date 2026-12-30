-- Plays a full two-game session in every mode, then rolls back everything it created.
-- A failure stops the whole setup, so the database stays as it was.

DO $$
DECLARE
  v_host uuid := (SELECT id FROM auth.users LIMIT 1);
  v_mode text; v_step text; v_detail text; v_room uuid; v_code text;
  v_ids uuid[]; v_id uuid; v_other uuid; v_live game_live_state%ROWTYPE; v_session game_sessions%ROWTYPE; g integer; i integer;
BEGIN
  IF v_host IS NULL THEN
    PERFORM set_config('impostor.report', COALESCE(current_setting('impostor.report', true), '') || E'Self-test SKIPPED: open the app once, then run this script again\n', false);
    RETURN;
  END IF;
  FOREACH v_mode IN ARRAY ARRAY['online', 'local', 'pass_play'] LOOP
    BEGIN
      v_step := 'create room';
      PERFORM set_config('request.jwt.claim.sub', v_host::text, true), set_config('request.jwt.claims', json_build_object('sub', v_host)::text, true);
      SELECT c.room_id, c.room_code INTO v_room, v_code FROM create_configured_room('Self-test host', v_mode, 4, 1, 2) c;
      v_step := 'seat players';
      FOR i IN 2..4 LOOP
        IF v_mode = 'pass_play' THEN
          PERFORM add_pass_play_player(v_room, 'Seat ' || i);
        ELSE
          v_id := gen_random_uuid();
          PERFORM set_config('request.jwt.claim.sub', v_id::text, true), set_config('request.jwt.claims', json_build_object('sub', v_id)::text, true);
          PERFORM join_room(v_code, 'Seat ' || i);
          PERFORM set_ready(v_room, true);
        END IF;
      END LOOP;
      PERFORM set_config('request.jwt.claim.sub', v_host::text, true), set_config('request.jwt.claims', json_build_object('sub', v_host)::text, true);
      IF v_mode <> 'pass_play' THEN PERFORM set_ready(v_room, true); END IF;
      v_ids := ARRAY(SELECT user_id FROM players WHERE room_id = v_room);
      v_step := 'start match';
      PERFORM start_game(v_room);

      FOR g IN 1..2 LOOP
        FOR i IN 1..60 LOOP
          SELECT * INTO v_live FROM game_live_state WHERE room_id = v_room;
          v_step := format('game %s, %s', g, COALESCE(v_live.phase, 'no state'));
          EXIT WHEN v_live.phase = 'results';
          IF v_live.phase = 'role-reveal' OR v_live.phase LIKE 'voting-%' THEN
            FOREACH v_id IN ARRAY v_ids LOOP
              IF v_mode <> 'pass_play' THEN
                PERFORM set_config('request.jwt.claim.sub', v_id::text, true), set_config('request.jwt.claims', json_build_object('sub', v_id)::text, true);
              END IF;
              IF v_live.phase = 'role-reveal' THEN
                PERFORM confirm_my_role_seen(v_room, v_id);
              ELSE
                SELECT user_id INTO v_other FROM players WHERE room_id = v_room AND user_id <> v_id LIMIT 1;
                PERFORM submit_vote(v_room, v_other, v_id, v_live.phase);
              END IF;
            END LOOP;
          ELSIF v_live.phase IN ('round2-selection', 'round3-selection') THEN
            v_id := v_live.current_asker_user_id;
            IF v_mode <> 'pass_play' THEN
              PERFORM set_config('request.jwt.claim.sub', v_id::text, true), set_config('request.jwt.claims', json_build_object('sub', v_id)::text, true);
            END IF;
            IF v_live.phase = 'round2-selection' THEN
              SELECT user_id INTO v_other FROM round2_options(v_room, v_id) LIMIT 1;
              PERFORM save_round2_selection(v_room, v_other, v_id);
              PERFORM confirm_round2_selection(v_room, v_id);
            ELSE
              SELECT user_id INTO v_other FROM round3_options(v_room, v_id) LIMIT 1;
              PERFORM save_round3_selection(v_room, v_other, v_id);
              PERFORM confirm_round3_selection(v_room, v_id);
            END IF;
          ELSE
            PERFORM set_config('request.jwt.claim.sub', v_host::text, true), set_config('request.jwt.claims', json_build_object('sub', v_host)::text, true);
            IF v_live.phase = 'discussion' THEN
              IF (SELECT count(*) FROM get_round_questions(v_room)) <> 4 THEN RAISE EXCEPTION 'questions are missing'; END IF;
              PERFORM advance_shared_discussion(v_room);
            ELSIF v_live.phase = 'host-decision' THEN
              PERFORM decide_round3(v_room, g = 1);
            ELSE
              SELECT * INTO v_session FROM game_sessions WHERE room_id = v_room;
              v_id := v_session.impostor_user_id;
              IF v_mode <> 'pass_play' THEN
                PERFORM set_config('request.jwt.claim.sub', v_id::text, true), set_config('request.jwt.claims', json_build_object('sub', v_id)::text, true);
              END IF;
              PERFORM submit_impostor_guess(v_room, v_session.secret_word, v_id);
            END IF;
          END IF;
        END LOOP;
        IF v_live.phase IS DISTINCT FROM 'results' THEN RAISE EXCEPTION 'the match never finished'; END IF;
        PERFORM set_config('request.jwt.claim.sub', v_host::text, true), set_config('request.jwt.claims', json_build_object('sub', v_host)::text, true);
        IF (SELECT winner FROM get_game_results(v_room)) IS DISTINCT FROM 'impostor' THEN RAISE EXCEPTION 'wrong winner'; END IF;
        IF g = 1 THEN PERFORM start_next_game(v_room); END IF;
      END LOOP;
      v_step := 'play again';
      PERFORM play_again(v_room);
      RAISE EXCEPTION 'self-test finished' USING ERRCODE = 'ZZ001';
    EXCEPTION
      WHEN SQLSTATE 'ZZ001' THEN
        PERFORM set_config('impostor.report', COALESCE(current_setting('impostor.report', true), '') || format(E'Self-test PASS: %s, two full games\n', v_mode), false);
      WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_CONTEXT;
        -- The rules of the original tables, so that one message is enough to find the cause. Definitions only, no data.
        SELECT v_detail || E'\n--- TABLE RULES ---\n' || string_agg(line, E'\n' ORDER BY line) INTO v_detail FROM (
          SELECT conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) AS line FROM pg_constraint
          WHERE connamespace = 'public'::regnamespace AND contype <> 'n'
          UNION ALL SELECT tablename || ' ' || indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexdef LIKE 'CREATE UNIQUE%'
          UNION ALL SELECT tgrelid::regclass || ' ' || pg_get_triggerdef(t.oid) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
            WHERE c.relnamespace = 'public'::regnamespace AND NOT tgisinternal AND tgenabled <> 'D'
          UNION ALL SELECT table_name || ' required without default: ' || string_agg(column_name || ' ' || udt_name, ', ' ORDER BY column_name)
            FROM information_schema.columns WHERE table_schema = 'public' AND is_nullable = 'NO' AND column_default IS NULL
              AND is_identity = 'NO' GROUP BY table_name) rules;
        RAISE EXCEPTION 'Self-test failed (%, %): %', v_mode, v_step, SQLERRM
          USING DETAIL = v_detail, HINT = 'Nothing was changed. Please copy this whole message.';
    END;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
END $$;
