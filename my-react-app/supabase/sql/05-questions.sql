-- Round 2 rule: not yourself, and not the player you asked in Round 1.
CREATE OR REPLACE FUNCTION public.round2_options(p_room_id uuid, p_player_id uuid)
RETURNS SETOF players LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.* FROM players p
  WHERE p.room_id = p_room_id AND p.user_id <> p_player_id
    AND NOT EXISTS (SELECT 1 FROM game_questions q WHERE q.room_id = p_room_id AND q.round_number = 1
                    AND q.asker_user_id = p_player_id AND q.target_user_id = p.user_id);
$$;

-- Round 3 rule: anyone but yourself.
CREATE OR REPLACE FUNCTION public.round3_options(p_room_id uuid, p_player_id uuid)
RETURNS SETOF players LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.* FROM players p WHERE p.room_id = p_room_id AND p.user_id <> p_player_id;
$$;

-- Next player who has not chosen yet, or the round's discussion when everyone has.
CREATE OR REPLACE FUNCTION public.begin_selection_turn(p_room_id uuid, p_phase text, p_round smallint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_asker uuid;
BEGIN
  SELECT p.user_id INTO v_asker FROM players p
  WHERE p.room_id = p_room_id
    AND NOT EXISTS (SELECT 1 FROM game_questions q WHERE q.room_id = p_room_id
                    AND q.round_number = p_round AND q.asker_user_id = p.user_id)
  ORDER BY p.joined_at, p.user_id LIMIT 1;

  IF v_asker IS NULL THEN
    PERFORM begin_shared_discussion(p_room_id, p_round);
    RETURN;
  END IF;

  UPDATE game_live_state
  SET phase = p_phase, current_round = p_round, current_question_id = NULL,
      current_asker_user_id = v_asker, current_target_user_id = NULL,
      turn_started_at = now(), turn_duration_seconds = 120, updated_at = now()
  WHERE room_id = p_room_id;
END;
$$;

-- Round 2 / Round 3 selection

CREATE OR REPLACE FUNCTION public.get_round2_candidates(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS TABLE(user_id uuid, display_name text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := resolve_actor(p_room_id, p_actor_id);
BEGIN
  RETURN QUERY SELECT o.user_id, o.display_name FROM round2_options(p_room_id, v_actor) o ORDER BY o.joined_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_round2_status(p_room_id uuid)
RETURNS TABLE(has_selected boolean, selected_count integer, total_players integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM players WHERE room_id = p_room_id AND players.user_id = v_uid
  ) AND NOT EXISTS (
    SELECT 1 FROM rooms WHERE id = p_room_id AND host_id = v_uid
  ) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;

  RETURN QUERY
  SELECT
    EXISTS (
      SELECT 1 FROM game_questions q
      WHERE q.room_id = p_room_id AND q.round_number = 2 AND q.asker_user_id = v_uid
    ),
    (SELECT COUNT(*)::integer FROM game_questions q WHERE q.room_id = p_room_id AND q.round_number = 2),
    (SELECT COUNT(*)::integer FROM players p WHERE p.room_id = p_room_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_round2_current_selection(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS TABLE(target_user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
BEGIN
  RETURN QUERY
  SELECT s.target_user_id
  FROM round2_selections s
  WHERE s.room_id = p_room_id AND s.asker_user_id = v_actor;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_round2_selection(
  p_room_id uuid,
  p_target_user_id uuid,
  p_actor_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_asker uuid;
BEGIN
  SELECT current_asker_user_id INTO v_asker
  FROM game_live_state
  WHERE room_id = p_room_id AND phase = 'round2-selection'
  FOR UPDATE;

  IF v_asker IS NULL OR v_asker <> v_actor THEN
    RAISE EXCEPTION 'It is not your turn';
  END IF;
  IF p_target_user_id = v_actor THEN
    RAISE EXCEPTION 'You cannot select yourself';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = p_target_user_id) THEN
    RAISE EXCEPTION 'Target is not in this room';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM round2_options(p_room_id, v_actor) o WHERE o.user_id = p_target_user_id) THEN
    RAISE EXCEPTION 'You already asked this player in Round 1';
  END IF;

  UPDATE round2_selections
  SET target_user_id = p_target_user_id, updated_at = now()
  WHERE room_id = p_room_id AND asker_user_id = v_actor;

  IF NOT FOUND THEN
    INSERT INTO round2_selections(room_id, asker_user_id, target_user_id, updated_at)
    VALUES (p_room_id, v_actor, p_target_user_id, now());
  END IF;

  UPDATE game_live_state
  SET current_target_user_id = p_target_user_id, updated_at = now()
  WHERE room_id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_round2_selection(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_target uuid;
BEGIN
  PERFORM lock_room(p_room_id);
  IF NOT EXISTS (SELECT 1 FROM game_live_state WHERE room_id = p_room_id
                 AND phase = 'round2-selection' AND current_asker_user_id = v_actor) THEN
    RAISE EXCEPTION 'It is not your turn';
  END IF;
  SELECT target_user_id INTO v_target FROM round2_selections WHERE room_id = p_room_id AND asker_user_id = v_actor;
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Choose a player before confirming';
  END IF;
  INSERT INTO game_questions(room_id, round_number, asker_user_id, target_user_id, is_done)
  VALUES (p_room_id, 2, v_actor, v_target, true);
  PERFORM begin_selection_turn(p_room_id, 'round2-selection', 2::smallint);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_round3_candidates(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS TABLE(user_id uuid, display_name text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := resolve_actor(p_room_id, p_actor_id);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM game_live_state WHERE room_id = p_room_id AND phase = 'round3-selection') THEN
    RAISE EXCEPTION 'Round 3 selection is not active';
  END IF;
  RETURN QUERY SELECT o.user_id, o.display_name FROM round3_options(p_room_id, v_actor) o ORDER BY o.joined_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_round3_selection(
  p_room_id uuid,
  p_target_user_id uuid,
  p_actor_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_asker uuid;
BEGIN
  SELECT current_asker_user_id INTO v_asker
  FROM game_live_state
  WHERE room_id = p_room_id AND phase = 'round3-selection'
  FOR UPDATE;

  IF v_asker IS NULL OR v_asker <> v_actor THEN
    RAISE EXCEPTION 'It is not your turn';
  END IF;
  IF p_target_user_id = v_actor THEN
    RAISE EXCEPTION 'You cannot select yourself';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = p_target_user_id) THEN
    RAISE EXCEPTION 'Target is not in this room';
  END IF;

  INSERT INTO round3_selections(room_id, asker_user_id, target_user_id, updated_at)
  VALUES (p_room_id, v_actor, p_target_user_id, now())
  ON CONFLICT (room_id, asker_user_id) DO UPDATE
  SET target_user_id = EXCLUDED.target_user_id, updated_at = now();

  UPDATE game_live_state
  SET current_target_user_id = p_target_user_id, updated_at = now()
  WHERE room_id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_round3_selection(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_target uuid;
BEGIN
  PERFORM lock_room(p_room_id);
  IF NOT EXISTS (SELECT 1 FROM game_live_state WHERE room_id = p_room_id
                 AND phase = 'round3-selection' AND current_asker_user_id = v_actor) THEN
    RAISE EXCEPTION 'It is not your turn';
  END IF;
  SELECT target_user_id INTO v_target FROM round3_selections WHERE room_id = p_room_id AND asker_user_id = v_actor;
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Choose a player before confirming';
  END IF;
  INSERT INTO game_questions(room_id, round_number, asker_user_id, target_user_id, is_done)
  VALUES (p_room_id, 3, v_actor, v_target, true);
  PERFORM begin_selection_turn(p_room_id, 'round3-selection', 3::smallint);
END;
$$;

CREATE OR REPLACE FUNCTION public.decide_round3(p_room_id uuid, p_start_round3 boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM lock_room(p_room_id);
  IF NOT EXISTS (SELECT 1 FROM rooms WHERE id = p_room_id AND host_id = auth.uid()) THEN
    RAISE EXCEPTION 'Only the host can decide Round 3';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM game_live_state WHERE room_id = p_room_id AND phase = 'host-decision') THEN
    RAISE EXCEPTION 'The host decision is not active';
  END IF;
  IF p_start_round3 THEN
    PERFORM begin_selection_turn(p_room_id, 'round3-selection', 3::smallint);
  ELSE
    PERFORM begin_voting(p_room_id, 'voting-final', 2::smallint);
  END IF;
END;
$$;

-- Any member may report an expired turn; the server checks the clock.
-- (It used to need the host, and failed whenever the late player was not the host.)
CREATE OR REPLACE FUNCTION public.finalize_selection_timeout(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_live game_live_state%ROWTYPE;
  v_target uuid;
  v_round smallint;
BEGIN
  IF NOT is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  PERFORM lock_room(p_room_id);
  SELECT * INTO v_live FROM game_live_state WHERE room_id = p_room_id FOR UPDATE;
  IF v_live.phase IS NULL OR v_live.phase NOT IN ('round2-selection', 'round3-selection')
     OR v_live.turn_started_at IS NULL
     OR now() < v_live.turn_started_at + make_interval(secs => v_live.turn_duration_seconds) THEN
    RETURN;
  END IF;

  -- Keep the player's saved choice; otherwise pick a valid one at random.
  IF v_live.phase = 'round2-selection' THEN
    v_round := 2;
    SELECT target_user_id INTO v_target FROM round2_selections
    WHERE room_id = p_room_id AND asker_user_id = v_live.current_asker_user_id;
    IF v_target IS NULL THEN
      SELECT o.user_id INTO v_target FROM round2_options(p_room_id, v_live.current_asker_user_id) o ORDER BY random() LIMIT 1;
    END IF;
  ELSE
    v_round := 3;
    SELECT target_user_id INTO v_target FROM round3_selections
    WHERE room_id = p_room_id AND asker_user_id = v_live.current_asker_user_id;
    IF v_target IS NULL THEN
      SELECT o.user_id INTO v_target FROM round3_options(p_room_id, v_live.current_asker_user_id) o ORDER BY random() LIMIT 1;
    END IF;
  END IF;

  INSERT INTO game_questions(room_id, round_number, asker_user_id, target_user_id, is_done)
  VALUES (p_room_id, v_round, v_live.current_asker_user_id, v_target, true);
  PERFORM begin_selection_turn(p_room_id, v_live.phase, v_round);
END;
$$;
