-- MAFIA: plays one match that the citizens win and one that the Mafia wins, then undoes both.
-- A failure stops the whole setup, so the database stays as it was.

DO $$
DECLARE
  v_host uuid := (SELECT id FROM auth.users LIMIT 1);
  v_goal text; v_room uuid; v_code text; v_ids uuid[]; v_id uuid; v_target uuid;
  v_step text := 'create room'; v_detail text; m mafia_matches%ROWTYPE; i integer;
BEGIN
  IF v_host IS NULL THEN
    PERFORM set_config('impostor.report', COALESCE(current_setting('impostor.report', true), '') || E'Mafia self-test SKIPPED: open the app once, then run this script again\n', false);
    RETURN;
  END IF;
  FOREACH v_goal IN ARRAY ARRAY['citizens', 'mafia'] LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', v_host::text, true), set_config('request.jwt.claims', json_build_object('sub', v_host)::text, true);
      SELECT c.room_id, c.room_code INTO v_room, v_code FROM mafia_create_room('Self-test host', '{"mafia_count": 2, "doctor_count": 1,
        "investigator_count": 1, "citizen_count": 3, "discussion_seconds": 60, "voting_seconds": 30, "night_seconds": 20, "revote_seconds": 20,
        "reveal_role": true, "doctor_self": true, "doctor_repeat": false, "tie_rule": "random"}') c;
      PERFORM set_ready(v_room, true);
      FOR i IN 2..7 LOOP
        v_id := gen_random_uuid();
        PERFORM set_config('request.jwt.claim.sub', v_id::text, true), set_config('request.jwt.claims', json_build_object('sub', v_id)::text, true);
        PERFORM join_room(v_code, 'Seat ' || i);
        PERFORM set_ready(v_room, true);
      END LOOP;
      PERFORM set_config('request.jwt.claim.sub', v_host::text, true), set_config('request.jwt.claims', json_build_object('sub', v_host)::text, true);
      v_step := 'start';
      PERFORM mafia_start(v_room);

      FOR i IN 1..120 LOOP
        SELECT * INTO m FROM mafia_matches WHERE room_id = v_room;
        v_step := format('round %s, %s', m.round, m.phase);
        EXIT WHEN m.phase = 'results';
        IF m.phase IN ('role-reveal', 'voting', 'revoting', 'mafia-pick', 'discussion') THEN
          -- Everybody agrees on one Mafia member, or on one of the others.
          SELECT user_id INTO v_target FROM mafia_players WHERE room_id = v_room AND alive
            AND (role = 'mafia') = (v_goal = 'citizens' AND m.phase <> 'mafia-pick') ORDER BY seat LIMIT 1;
          v_ids := ARRAY(SELECT user_id FROM mafia_players WHERE room_id = v_room AND alive AND (m.phase <> 'mafia-pick' OR role = 'mafia'));
          FOREACH v_id IN ARRAY v_ids LOOP
            PERFORM set_config('request.jwt.claim.sub', v_id::text, true), set_config('request.jwt.claims', json_build_object('sub', v_id)::text, true);
            IF m.phase = 'role-reveal' THEN PERFORM mafia_confirm_role(v_room);
            ELSIF m.phase = 'discussion' THEN
              IF v_id = v_ids[1] THEN PERFORM mafia_add_time(v_room); END IF;
              PERFORM mafia_done_talking(v_room, true);
            ELSIF m.phase = 'mafia-pick' THEN PERFORM mafia_night_action(v_room, v_target);
            ELSE PERFORM mafia_vote(v_room, CASE WHEN v_id = v_target
              THEN (SELECT user_id FROM mafia_players WHERE room_id = v_room AND alive AND user_id <> v_id LIMIT 1) ELSE v_target END, m.round, m.phase);
            END IF;
            PERFORM mafia_get_state(v_room);
          END LOOP;
          IF m.phase = 'mafia-pick' THEN PERFORM mafia_advance(v_room); END IF;
        ELSE
          PERFORM mafia_advance(v_room);
        END IF;
      END LOOP;
      IF m.winner IS DISTINCT FROM v_goal THEN RAISE EXCEPTION 'expected % to win, got %', v_goal, COALESCE(m.winner, 'nobody'); END IF;
      v_step := 'another match';
      PERFORM set_config('request.jwt.claim.sub', v_host::text, true), set_config('request.jwt.claims', json_build_object('sub', v_host)::text, true);
      PERFORM mafia_start(v_room);
      RAISE EXCEPTION 'self-test finished' USING ERRCODE = 'ZZ001';
    EXCEPTION
      WHEN SQLSTATE 'ZZ001' THEN
        PERFORM set_config('impostor.report', COALESCE(current_setting('impostor.report', true), '') || format(E'Mafia self-test PASS: a full match won by the %s\n', v_goal), false);
      WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_CONTEXT;
        RAISE EXCEPTION 'Mafia self-test failed (%): %', v_step, SQLERRM
          USING DETAIL = v_detail, HINT = 'Nothing was changed. Please copy this whole message.';
    END;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
END $$;
