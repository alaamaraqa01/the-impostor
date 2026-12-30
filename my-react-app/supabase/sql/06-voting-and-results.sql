-- Voting, points, the impostor's guess, and results.

CREATE OR REPLACE FUNCTION public.voting_round_number(p_phase text)
RETURNS smallint
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_phase
    WHEN 'voting-1' THEN 1
    WHEN 'voting-2' THEN 2
    WHEN 'voting-3' THEN 3
    WHEN 'voting-final' THEN 4
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.stage_points(p_round smallint)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_round
    WHEN 1 THEN 300
    WHEN 2 THEN 200
    WHEN 3 THEN 150
    WHEN 4 THEN 100
    ELSE 0
  END;
$$;

-- Pass & Play shares one device, so its votes are not timed.
CREATE OR REPLACE FUNCTION public.begin_voting(p_room_id uuid, p_phase text, p_round smallint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_room rooms%ROWTYPE;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE id = p_room_id;
  UPDATE game_live_state
  SET phase = p_phase, current_round = p_round, current_question_id = NULL,
      current_asker_user_id = NULL, current_target_user_id = NULL,
      turn_started_at = CASE WHEN v_room.game_mode = 'pass_play' THEN NULL ELSE now() END,
      turn_duration_seconds = COALESCE(v_room.voting_seconds, 45), updated_at = now()
  WHERE room_id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_voting_status(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS TABLE(voted_count integer, total_players integer, has_voted boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_phase text;
  v_round smallint;
BEGIN
  SELECT phase INTO v_phase FROM game_live_state WHERE room_id = p_room_id;
  v_round := voting_round_number(v_phase);
  IF v_round IS NULL THEN
    RAISE EXCEPTION 'Voting is not active';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT COUNT(*)::integer FROM game_votes v WHERE v.room_id = p_room_id AND v.round_number = v_round),
    (SELECT COUNT(*)::integer FROM players p WHERE p.room_id = p_room_id),
    EXISTS (
      SELECT 1 FROM game_votes v
      WHERE v.room_id = p_room_id AND v.round_number = v_round AND v.voter_user_id = v_actor
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_voting_choice(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_phase text;
  v_round smallint;
  v_choice uuid;
BEGIN
  SELECT phase INTO v_phase FROM game_live_state WHERE room_id = p_room_id;
  v_round := voting_round_number(v_phase);

  SELECT suspect_user_id INTO v_choice
  FROM game_votes
  WHERE room_id = p_room_id
    AND voter_user_id = v_actor
    AND round_number = v_round;

  RETURN v_choice;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_vote(
  p_room_id uuid, p_suspect_user_id uuid, p_actor_id uuid DEFAULT NULL, p_expected_phase text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_phase text;
  v_round smallint;
BEGIN
  PERFORM lock_room(p_room_id);
  SELECT phase INTO v_phase FROM game_live_state WHERE room_id = p_room_id FOR UPDATE;
  v_round := voting_round_number(v_phase);
  IF v_round IS NULL THEN
    RAISE EXCEPTION 'Voting is not active';
  END IF;
  IF p_expected_phase IS NOT NULL AND p_expected_phase <> v_phase THEN
    RAISE EXCEPTION 'This vote has already closed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = v_actor) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  IF p_suspect_user_id = v_actor THEN
    RAISE EXCEPTION 'You cannot vote for yourself';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = p_suspect_user_id) THEN
    RAISE EXCEPTION 'Suspect is not in this room';
  END IF;

  UPDATE game_votes SET suspect_user_id = p_suspect_user_id, updated_at = now()
  WHERE room_id = p_room_id AND voter_user_id = v_actor AND round_number = v_round;
  IF NOT FOUND THEN
    INSERT INTO game_votes(room_id, voter_user_id, suspect_user_id, round_number, updated_at)
    VALUES (p_room_id, v_actor, p_suspect_user_id, v_round, now());
    INSERT INTO game_vote_history(room_id, game_number, round_number, voter_user_id, suspect_user_id)
    SELECT p_room_id, current_game_number, v_round, v_actor, p_suspect_user_id FROM rooms WHERE id = p_room_id;
  END IF;

  IF (SELECT count(*) FROM game_votes WHERE room_id = p_room_id AND round_number = v_round)
     >= (SELECT count(*) FROM players WHERE room_id = p_room_id) THEN
    PERFORM complete_voting_round(p_room_id, v_phase);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.score_voting_round(p_room_id uuid, p_round smallint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_game integer;
  v_player players%ROWTYPE;
  v_final uuid;
  v_final_correct boolean;
  v_ever_correct boolean;
  v_had_full boolean;
  v_award integer;
  v_key text;
BEGIN
  SELECT current_game_number INTO v_game FROM rooms WHERE id = p_room_id;
  v_key := 'round_' || p_round::text;

  FOR v_player IN SELECT * FROM players WHERE room_id = p_room_id LOOP
    IF is_impostor_in_room(p_room_id, v_player.user_id) THEN
      INSERT INTO game_match_scores(room_id, game_number, user_id, display_name, points, breakdown)
      VALUES (p_room_id, v_game, v_player.user_id, v_player.display_name, 0, '{}'::jsonb)
      ON CONFLICT (room_id, game_number, user_id) DO UPDATE
      SET display_name = EXCLUDED.display_name;
      CONTINUE;
    END IF;

    SELECT suspect_user_id INTO v_final
    FROM game_votes
    WHERE room_id = p_room_id
      AND voter_user_id = v_player.user_id
      AND round_number = p_round;

    v_final_correct := v_final IS NOT NULL AND is_impostor_in_room(p_room_id, v_final);

    SELECT EXISTS (
      SELECT 1 FROM game_vote_history h
      WHERE h.room_id = p_room_id
        AND h.game_number = v_game
        AND h.voter_user_id = v_player.user_id
        AND h.round_number = p_round
        AND is_impostor_in_room(p_room_id, h.suspect_user_id)
    ) INTO v_ever_correct;

    SELECT COALESCE((breakdown ->> 'had_full_correct')::boolean, false)
    INTO v_had_full
    FROM game_match_scores
    WHERE room_id = p_room_id AND game_number = v_game AND user_id = v_player.user_id;

    IF EXISTS (
      SELECT 1 FROM game_match_scores
      WHERE room_id = p_room_id
        AND game_number = v_game
        AND user_id = v_player.user_id
        AND breakdown ? v_key
    ) THEN
      CONTINUE;
    END IF;

    IF v_final_correct THEN
      v_award := stage_points(p_round);
    ELSIF v_ever_correct OR COALESCE(v_had_full, false) THEN
      v_award := 50;
    ELSE
      v_award := 0;
    END IF;

    INSERT INTO game_match_scores(room_id, game_number, user_id, display_name, points, breakdown)
    VALUES (
      p_room_id, v_game, v_player.user_id, v_player.display_name, v_award,
      jsonb_build_object(v_key, v_award, 'had_full_correct', COALESCE(v_had_full, false) OR v_final_correct)
    )
    ON CONFLICT (room_id, game_number, user_id) DO UPDATE
    SET points = game_match_scores.points + EXCLUDED.points,
        breakdown = game_match_scores.breakdown || EXCLUDED.breakdown,
        display_name = EXCLUDED.display_name;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_voting_round(p_room_id uuid, p_phase text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM score_voting_round(p_room_id, voting_round_number(p_phase));

  IF p_phase = 'voting-1' THEN
    PERFORM begin_selection_turn(p_room_id, 'round2-selection', 2::smallint);
  ELSIF p_phase = 'voting-2' THEN
    UPDATE game_live_state SET phase = 'host-decision', current_round = 2 WHERE room_id = p_room_id;
    PERFORM start_phase_clock(p_room_id, 60);
  ELSIF p_phase = 'voting-3' THEN
    PERFORM begin_voting(p_room_id, 'voting-final', 3::smallint);
  ELSE
    UPDATE game_live_state SET phase = 'impostor-guess' WHERE room_id = p_room_id;
    PERFORM start_phase_clock(p_room_id, 60);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_voting_timeout(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_live game_live_state%ROWTYPE;
BEGIN
  IF NOT is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  PERFORM lock_room(p_room_id);
  SELECT * INTO v_live FROM game_live_state WHERE room_id = p_room_id FOR UPDATE;
  IF v_live.phase IS NULL OR voting_round_number(v_live.phase) IS NULL OR v_live.turn_started_at IS NULL
     OR now() < v_live.turn_started_at + make_interval(secs => v_live.turn_duration_seconds) THEN
    RETURN;
  END IF;
  PERFORM complete_voting_round(p_room_id, v_live.phase);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_impostor_guess_state(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS TABLE(is_impostor boolean, has_guessed boolean, guess text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_guess text;
BEGIN
  SELECT selected_word INTO v_guess FROM game_impostor_guesses WHERE room_id = p_room_id;

  RETURN QUERY
  SELECT
    is_impostor_in_room(p_room_id, v_actor),
    (v_guess IS NOT NULL),
    CASE WHEN is_impostor_in_room(p_room_id, v_actor) THEN v_guess ELSE NULL END;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_impostor_word_options(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS TABLE(option_word text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := resolve_actor(p_room_id, p_actor_id);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM game_live_state WHERE room_id = p_room_id AND phase = 'impostor-guess') THEN
    RAISE EXCEPTION 'Impostor guess is not active';
  END IF;
  IF NOT is_impostor_in_room(p_room_id, v_actor) THEN
    RAISE EXCEPTION 'Only the impostor can guess';
  END IF;
  RETURN QUERY SELECT unnest(ensure_word_options(p_room_id));
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_impostor_guess(p_room_id uuid, p_selected_word text, p_actor_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_word text;
BEGIN
  PERFORM lock_room(p_room_id);
  IF NOT EXISTS (SELECT 1 FROM game_live_state WHERE room_id = p_room_id AND phase = 'impostor-guess') THEN
    RAISE EXCEPTION 'Impostor guess is not active';
  END IF;
  IF NOT is_impostor_in_room(p_room_id, v_actor) THEN
    RAISE EXCEPTION 'Only the impostor can guess';
  END IF;
  SELECT o INTO v_word FROM unnest(ensure_word_options(p_room_id)) o
  WHERE lower(btrim(o)) = lower(btrim(p_selected_word)) LIMIT 1;
  IF v_word IS NULL THEN
    RAISE EXCEPTION 'Select a word from the available options';
  END IF;
  INSERT INTO game_impostor_guesses(room_id, impostor_user_id, selected_word) VALUES (p_room_id, v_actor, v_word);
  PERFORM finish_match(p_room_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_match(p_room_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session game_sessions%ROWTYPE;
  v_guess text;
  v_correct boolean;
  v_winner text;
  v_names text;
  v_game integer;
  v_games integer;
BEGIN
  SELECT * INTO v_session FROM game_sessions WHERE room_id = p_room_id;
  SELECT selected_word INTO v_guess FROM game_impostor_guesses WHERE room_id = p_room_id;
  SELECT current_game_number, games_count INTO v_game, v_games FROM rooms WHERE id = p_room_id;

  v_correct := v_guess IS NOT NULL AND lower(trim(v_guess)) = lower(trim(v_session.secret_word));
  v_winner := CASE WHEN v_correct THEN 'impostor' ELSE 'players' END;

  SELECT string_agg(p.display_name, ', ' ORDER BY p.joined_at)
  INTO v_names
  FROM players p
  WHERE p.room_id = p_room_id
    AND (
      p.user_id = v_session.impostor_user_id
      OR p.user_id = ANY (COALESCE(v_session.impostor_user_ids, ARRAY[]::uuid[]))
    );

  UPDATE game_sessions
  SET status = 'finished', winner = v_winner
  WHERE room_id = p_room_id;

  INSERT INTO game_match_outcomes(
    room_id, game_number, secret_word, impostor_user_ids, impostor_names,
    impostor_guess, guess_correct, winner
  ) VALUES (
    p_room_id, v_game, v_session.secret_word,
    COALESCE(NULLIF(v_session.impostor_user_ids, ARRAY[]::uuid[]), ARRAY[v_session.impostor_user_id]),
    v_names, v_guess, v_correct, v_winner
  )
  ON CONFLICT (room_id, game_number) DO UPDATE
  SET impostor_guess = EXCLUDED.impostor_guess,
      guess_correct = EXCLUDED.guess_correct,
      winner = EXCLUDED.winner,
      impostor_names = EXCLUDED.impostor_names,
      finished_at = now();

  UPDATE game_live_state
  SET phase = 'results',
      current_question_id = NULL,
      current_asker_user_id = NULL,
      current_target_user_id = NULL,
      turn_started_at = NULL,
      updated_at = now()
  WHERE room_id = p_room_id;

  UPDATE rooms
  SET status = CASE WHEN v_game >= v_games THEN 'finished' ELSE 'playing' END,
      session_complete = (v_game >= v_games)
  WHERE id = p_room_id;
END;
$$;

-- Falls back to the saved score names, so an impostor who left is still revealed.
CREATE OR REPLACE FUNCTION public.get_game_results(p_room_id uuid)
RETURNS TABLE(winner text, impostor_user_id uuid, impostor_name text, secret_word text, impostor_guess text, guess_correct boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM game_live_state l WHERE l.room_id = p_room_id AND l.phase = 'results') THEN
    RAISE EXCEPTION 'Results are not available yet';
  END IF;
  RETURN QUERY
  SELECT gs.winner, gs.impostor_user_id,
    (SELECT string_agg(s.display_name, ', ' ORDER BY s.display_name) FROM game_match_scores s
     WHERE s.room_id = gs.room_id AND s.game_number = gs.game_number AND is_impostor_in_room(gs.room_id, s.user_id)),
    gs.secret_word, g.selected_word,
    lower(btrim(g.selected_word)) = lower(btrim(gs.secret_word))
  FROM game_sessions gs LEFT JOIN game_impostor_guesses g ON g.room_id = gs.room_id
  WHERE gs.room_id = p_room_id;
END;
$$;

-- Only finished games: scores of a running game would give the impostor away.
CREATE OR REPLACE FUNCTION public.get_session_results(p_room_id uuid)
RETURNS TABLE(user_id uuid, display_name text, total_points integer, rank integer, games jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  RETURN QUERY
  WITH totals AS (
    SELECT s.user_id AS uid, max(s.display_name) AS label, sum(s.points)::integer AS total,
      jsonb_agg(jsonb_build_object('game', s.game_number, 'points', s.points, 'breakdown', s.breakdown)
                ORDER BY s.game_number) AS per_game
    FROM game_match_scores s
    JOIN game_match_outcomes o ON o.room_id = s.room_id AND o.game_number = s.game_number
    WHERE s.room_id = p_room_id GROUP BY s.user_id
  )
  SELECT t.uid, t.label, t.total, rank() OVER (ORDER BY t.total DESC)::integer, t.per_game
  FROM totals t ORDER BY t.total DESC, t.label;
END;
$$;
