-- Starting a match, dealing roles, discussion, time limits, players leaving, and rematches.

CREATE OR REPLACE FUNCTION public.is_impostor_in_room(p_room_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM game_sessions gs
    WHERE gs.room_id = p_room_id
      AND (
        p_user_id = gs.impostor_user_id
        OR p_user_id = ANY (COALESCE(gs.impostor_user_ids, ARRAY[]::uuid[]))
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.pick_secret_word(p_room_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_word text;
BEGIN
  SELECT w.word INTO v_word
  FROM game_words w
  WHERE COALESCE(w.is_active, true)
    AND NOT EXISTS (
      SELECT 1 FROM room_used_words u
      WHERE u.room_id = p_room_id AND lower(u.word) = lower(w.word)
    )
  ORDER BY random()
  LIMIT 1;

  IF v_word IS NULL THEN
    DELETE FROM room_used_words WHERE room_id = p_room_id;
    SELECT w.word INTO v_word
    FROM game_words w
    WHERE COALESCE(w.is_active, true)
    ORDER BY random()
    LIMIT 1;
  END IF;

  IF v_word IS NULL THEN
    RAISE EXCEPTION 'No secret words are available';
  END IF;

  INSERT INTO room_used_words(room_id, word) VALUES (p_room_id, v_word)
  ON CONFLICT DO NOTHING;
  RETURN v_word;
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_match_state(p_room_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM game_questions WHERE room_id = p_room_id;
  DELETE FROM game_votes WHERE room_id = p_room_id;
  DELETE FROM round2_selections WHERE room_id = p_room_id;
  DELETE FROM round3_selections WHERE room_id = p_room_id;
  DELETE FROM game_player_states WHERE room_id = p_room_id;
  DELETE FROM game_impostor_guesses WHERE room_id = p_room_id;
  DELETE FROM game_live_state WHERE room_id = p_room_id;
  DELETE FROM game_sessions WHERE room_id = p_room_id;
END;
$$;

-- Role reveal, the host's Round 3 decision and the impostor's guess had no time limit, so one closed browser
-- tab blocked the table for good. Pass & Play stays untimed: its players share one device.
CREATE OR REPLACE FUNCTION public.start_phase_clock(p_room_id uuid, p_seconds integer)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE game_live_state l
  SET turn_started_at = CASE WHEN r.game_mode = 'pass_play' THEN NULL ELSE now() END,
      turn_duration_seconds = p_seconds, updated_at = now()
  FROM rooms r WHERE r.id = p_room_id AND l.room_id = p_room_id;
$$;

CREATE OR REPLACE FUNCTION public.ensure_word_options(p_room_id uuid)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_word text;
  v_options text[];
BEGIN
  SELECT secret_word, word_options INTO v_word, v_options FROM game_sessions WHERE room_id = p_room_id FOR UPDATE;
  IF v_word IS NULL THEN
    RAISE EXCEPTION 'Game state not found';
  END IF;
  IF v_options IS NOT NULL THEN
    RETURN v_options;
  END IF;

  -- The secret word plus 5 others, shuffled and stored. Drawing again on each call
  -- would expose the secret as the only word that always appears.
  SELECT array_agg(o.word ORDER BY random()) INTO v_options FROM (
    SELECT v_word AS word
    UNION ALL
    (SELECT w.word FROM game_words w
     WHERE COALESCE(w.is_active, true) AND lower(btrim(w.word)) <> lower(btrim(v_word))
     ORDER BY random() LIMIT 5)
  ) o;
  UPDATE game_sessions SET word_options = v_options WHERE room_id = p_room_id;
  RETURN v_options;
END;
$$;

CREATE OR REPLACE FUNCTION public.begin_match(p_room_id uuid, p_require_ready boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_room rooms%ROWTYPE;
  v_count integer;
  v_ready integer;
  v_ids uuid[];
  v_impostors uuid[];
  v_game integer;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE id = p_room_id FOR UPDATE;
  SELECT count(*), count(*) FILTER (WHERE is_ready) INTO v_count, v_ready FROM players WHERE room_id = p_room_id;

  IF v_count < 3 THEN
    RAISE EXCEPTION 'At least 3 players are required';
  END IF;
  IF v_count > v_room.max_players THEN
    RAISE EXCEPTION 'Too many players for this room';
  END IF;
  IF v_room.impostor_count > v_count - 2 THEN
    RAISE EXCEPTION 'Impostor count must leave at least two normal players';
  END IF;
  IF p_require_ready AND v_room.game_mode <> 'pass_play' AND v_ready <> v_count THEN
    RAISE EXCEPTION 'Everyone must be ready';
  END IF;
  v_game := COALESCE(v_room.current_game_number, 0) + 1;
  IF v_room.session_complete OR v_game > v_room.games_count THEN
    RAISE EXCEPTION 'All games in this session are complete';
  END IF;

  PERFORM reset_match_state(p_room_id);

  v_ids := ARRAY(SELECT user_id FROM players WHERE room_id = p_room_id ORDER BY random());
  v_impostors := v_ids[1:v_room.impostor_count];
  INSERT INTO game_sessions(room_id, impostor_user_id, impostor_user_ids, secret_word, current_round, status, game_number)
  VALUES (p_room_id, v_impostors[1], v_impostors, pick_secret_word(p_room_id), 1, 'active', v_game);
  PERFORM ensure_word_options(p_room_id);

  INSERT INTO game_player_states(room_id, user_id, has_seen_role)
  SELECT p_room_id, user_id, false FROM players WHERE room_id = p_room_id;

  -- Shuffled again, so the Round 1 question ring says nothing about roles.
  v_ids := ARRAY(SELECT user_id FROM players WHERE room_id = p_room_id ORDER BY random());
  INSERT INTO game_questions(room_id, round_number, asker_user_id, target_user_id, is_done)
  SELECT p_room_id, 1, v_ids[i], v_ids[i % v_count + 1], false FROM generate_series(1, v_count) i;

  INSERT INTO game_live_state(room_id, phase, current_round, turn_started_at, turn_duration_seconds)
  VALUES (p_room_id, 'role-reveal', 1, NULL, 60);

  UPDATE rooms SET status = 'playing', current_game_number = v_game, session_complete = false WHERE id = p_room_id;
  IF v_room.game_mode <> 'pass_play' THEN
    UPDATE players SET is_ready = false WHERE room_id = p_room_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_game(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_room rooms%ROWTYPE;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL OR v_room.status <> 'waiting' THEN
    RAISE EXCEPTION 'Room not found or game already started';
  END IF;
  IF v_room.host_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the host can start the game';
  END IF;
  PERFORM begin_match(p_room_id, true);
  PERFORM start_phase_clock(p_room_id, 90);
END;
$$;

-- The host starts the next game. If the host is gone, anybody at the table can after 20 seconds.
CREATE OR REPLACE FUNCTION public.start_next_game(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_host uuid;
  v_live game_live_state%ROWTYPE;
BEGIN
  SELECT host_id INTO v_host FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_host IS NULL THEN
    RAISE EXCEPTION 'Room not found';
  END IF;
  SELECT * INTO v_live FROM game_live_state WHERE room_id = p_room_id;
  IF v_host IS DISTINCT FROM auth.uid()
     AND NOT (is_room_member(p_room_id) AND v_live.phase IS NOT DISTINCT FROM 'results'
              AND now() >= v_live.updated_at + interval '20 seconds') THEN
    RAISE EXCEPTION 'Only the host can start the next game';
  END IF;
  IF v_live.phase IS DISTINCT FROM 'results' THEN
    RAISE EXCEPTION 'The current game is not finished';
  END IF;
  PERFORM begin_match(p_room_id, false);
  PERFORM start_phase_clock(p_room_id, 90);
END;
$$;

-- New session, same players. Clears the old session's scores, which otherwise blocked new ones.
CREATE OR REPLACE FUNCTION public.play_again(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_host uuid;
BEGIN
  SELECT host_id INTO v_host FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_host IS DISTINCT FROM auth.uid() OR v_host IS NULL THEN
    RAISE EXCEPTION 'Only the host can start another match';
  END IF;
  IF EXISTS (SELECT 1 FROM game_live_state WHERE room_id = p_room_id AND phase <> 'results') THEN
    RAISE EXCEPTION 'The current game is not finished';
  END IF;

  PERFORM reset_match_state(p_room_id);
  DELETE FROM game_match_scores WHERE room_id = p_room_id;
  DELETE FROM game_match_outcomes WHERE room_id = p_room_id;
  DELETE FROM game_vote_history WHERE room_id = p_room_id;
  DELETE FROM room_used_words WHERE room_id = p_room_id;
  UPDATE players SET is_ready = false WHERE room_id = p_room_id;
  UPDATE rooms SET status = 'waiting', current_game_number = 0, session_complete = false WHERE id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_game_state(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS TABLE(
  is_impostor boolean,
  secret_word text,
  target_user_id uuid,
  target_name text,
  current_round integer,
  game_status text,
  winner text,
  impostor_user_id uuid,
  impostor_name text,
  impostor_guess text,
  guess_correct boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := resolve_actor(p_room_id, p_actor_id);
  v_session game_sessions%ROWTYPE;
  v_target uuid;
  v_phase text;
  v_guess text;
BEGIN
  SELECT * INTO v_session FROM game_sessions WHERE room_id = p_room_id;
  IF v_session.room_id IS NULL THEN
    RAISE EXCEPTION 'Game state not found';
  END IF;

  SELECT phase INTO v_phase FROM game_live_state WHERE room_id = p_room_id;
  SELECT selected_word INTO v_guess FROM game_impostor_guesses WHERE room_id = p_room_id;

  SELECT q.target_user_id INTO v_target
  FROM game_questions q
  WHERE q.room_id = p_room_id
    AND q.asker_user_id = v_actor
    AND q.round_number = 1
  LIMIT 1;

  RETURN QUERY
  SELECT
    is_impostor_in_room(p_room_id, v_actor),
    CASE
      WHEN v_phase = 'results' THEN v_session.secret_word
      WHEN is_impostor_in_room(p_room_id, v_actor) THEN NULL
      ELSE v_session.secret_word
    END,
    v_target,
    (SELECT display_name FROM players p WHERE p.room_id = p_room_id AND p.user_id = v_target),
    v_session.current_round::integer,
    v_session.status,
    CASE WHEN v_phase = 'results' THEN v_session.winner ELSE NULL END,
    CASE WHEN v_phase = 'results' THEN v_session.impostor_user_id ELSE NULL END,
    CASE WHEN v_phase = 'results' THEN (
      SELECT string_agg(p.display_name, ', ')
      FROM players p
      WHERE p.room_id = p_room_id
        AND (
          p.user_id = v_session.impostor_user_id
          OR p.user_id = ANY (COALESCE(v_session.impostor_user_ids, ARRAY[]::uuid[]))
        )
    ) ELSE NULL END,
    CASE WHEN v_phase = 'results' THEN v_guess ELSE NULL END,
    CASE
      WHEN v_phase = 'results' AND v_guess IS NOT NULL
        THEN lower(trim(v_guess)) = lower(trim(v_session.secret_word))
      ELSE NULL
    END;
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_my_role_seen(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := resolve_actor(p_room_id, p_actor_id);
BEGIN
  PERFORM lock_room(p_room_id);
  -- Without this check, a late or repeated confirmation restarted Round 1.
  IF NOT EXISTS (SELECT 1 FROM game_live_state WHERE room_id = p_room_id AND phase = 'role-reveal') THEN
    RETURN;
  END IF;
  UPDATE game_player_states SET has_seen_role = true WHERE room_id = p_room_id AND user_id = v_actor;
  IF NOT EXISTS (SELECT 1 FROM game_player_states WHERE room_id = p_room_id AND NOT has_seen_role) THEN
    PERFORM begin_shared_discussion(p_room_id, 1::smallint);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.begin_shared_discussion(p_room_id uuid, p_round smallint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seconds integer;
BEGIN
  SELECT COALESCE(discussion_seconds, 180) INTO v_seconds
  FROM rooms WHERE id = p_room_id;

  UPDATE game_questions
  SET is_done = true
  WHERE room_id = p_room_id AND round_number = p_round;

  UPDATE game_live_state
  SET phase = 'discussion',
      current_round = p_round,
      current_question_id = NULL,
      current_asker_user_id = NULL,
      current_target_user_id = NULL,
      turn_started_at = now(),
      turn_duration_seconds = v_seconds,
      updated_at = now()
  WHERE room_id = p_room_id;

  UPDATE game_sessions
  SET current_round = p_round
  WHERE room_id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_shared_discussion(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_host uuid;
  v_live game_live_state%ROWTYPE;
BEGIN
  PERFORM lock_room(p_room_id);
  SELECT host_id INTO v_host FROM rooms WHERE id = p_room_id;
  IF v_uid IS NULL OR (v_host <> v_uid
     AND NOT EXISTS (SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = v_uid)) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;

  SELECT * INTO v_live FROM game_live_state WHERE room_id = p_room_id FOR UPDATE;
  IF v_live.phase IS DISTINCT FROM 'discussion' THEN
    RAISE EXCEPTION 'Shared discussion is not active';
  END IF;
  IF v_uid <> v_host AND COALESCE(now() < v_live.turn_started_at + make_interval(secs => v_live.turn_duration_seconds), true) THEN
    RAISE EXCEPTION 'Only the host can end discussion before time is up';
  END IF;

  PERFORM begin_voting(p_room_id,
    CASE v_live.current_round WHEN 1 THEN 'voting-1' WHEN 2 THEN 'voting-2' ELSE 'voting-3' END,
    v_live.current_round::smallint);
END;
$$;

-- Who asks whom, for the discussion screen. Round 1 pairs were dealt but never shown, although the
-- Round 2 rule ("not the player who asked you in Round 1") depends on them. Reveals nothing about roles.
CREATE OR REPLACE FUNCTION public.get_round_questions(p_room_id uuid)
RETURNS TABLE(asker_user_id uuid, target_user_id uuid) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  RETURN QUERY
    SELECT q.asker_user_id, q.target_user_id
    FROM game_questions q
    JOIN game_live_state l ON l.room_id = q.room_id AND l.phase = 'discussion' AND l.current_round = q.round_number
    JOIN players a ON a.room_id = q.room_id AND a.user_id = q.asker_user_id
    JOIN players b ON b.room_id = q.room_id AND b.user_id = q.target_user_id
    WHERE q.room_id = p_room_id
    ORDER BY a.joined_at, a.user_id;
END;
$$;

-- Any member may report that time is up; only the server clock decides.
--   role reveal   -> the match goes on without waiting for the missing confirmation
--   host decision -> straight to the final vote
--   guess         -> no guess was made, so the players win
CREATE OR REPLACE FUNCTION public.expire_phase(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_live game_live_state%ROWTYPE;
BEGIN
  IF NOT is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  PERFORM lock_room(p_room_id);
  SELECT * INTO v_live FROM game_live_state WHERE room_id = p_room_id FOR UPDATE;
  IF v_live.phase IS NULL OR v_live.phase NOT IN ('role-reveal', 'host-decision', 'impostor-guess')
     OR v_live.turn_started_at IS NULL
     OR now() < v_live.turn_started_at + make_interval(secs => v_live.turn_duration_seconds) THEN
    RETURN;
  END IF;
  IF v_live.phase = 'role-reveal' THEN
    UPDATE game_player_states SET has_seen_role = true WHERE room_id = p_room_id;
    PERFORM begin_shared_discussion(p_room_id, 1::smallint);
  ELSIF v_live.phase = 'host-decision' THEN
    PERFORM begin_voting(p_room_id, 'voting-final', 2::smallint);
  ELSE
    PERFORM finish_match(p_room_id);
  END IF;
END;
$$;

-- Keeps a running match moving after a player's row was removed.
CREATE OR REPLACE FUNCTION public.resolve_departure(p_room_id uuid, p_player_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_live game_live_state%ROWTYPE;
  v_players integer;
  v_impostors integer;
  v_round smallint;
  v_game integer;
BEGIN
  SELECT * INTO v_live FROM game_live_state WHERE room_id = p_room_id FOR UPDATE;
  IF v_live.room_id IS NULL OR v_live.phase = 'results' THEN
    RETURN;
  END IF;

  DELETE FROM game_player_states WHERE room_id = p_room_id AND user_id = p_player_id;
  DELETE FROM round2_selections WHERE room_id = p_room_id AND p_player_id IN (asker_user_id, target_user_id);
  DELETE FROM round3_selections WHERE room_id = p_room_id AND p_player_id IN (asker_user_id, target_user_id);

  SELECT count(*), count(*) FILTER (WHERE is_impostor_in_room(p_room_id, user_id))
  INTO v_players, v_impostors FROM players WHERE room_id = p_room_id;

  IF v_live.phase = 'impostor-guess' THEN
    -- Voting is over; without an impostor left to guess, the players win.
    IF v_impostors = 0 THEN
      PERFORM finish_match(p_room_id);
    END IF;
    RETURN;
  END IF;

  -- Below the minimum needed to start a match: abandon it without a winner.
  IF v_players < 3 OR v_impostors = 0 OR v_players - v_impostors < 2 THEN
    SELECT current_game_number INTO v_game FROM rooms WHERE id = p_room_id;
    DELETE FROM game_match_scores WHERE room_id = p_room_id AND game_number = v_game;
    DELETE FROM game_vote_history WHERE room_id = p_room_id AND game_number = v_game;
    PERFORM reset_match_state(p_room_id);
    UPDATE players SET is_ready = false WHERE room_id = p_room_id;
    UPDATE rooms SET status = 'waiting', current_game_number = GREATEST(v_game - 1, 0) WHERE id = p_room_id;
    RETURN;
  END IF;

  IF v_live.phase = 'role-reveal' THEN
    IF NOT EXISTS (SELECT 1 FROM game_player_states WHERE room_id = p_room_id AND NOT has_seen_role) THEN
      PERFORM begin_shared_discussion(p_room_id, 1::smallint);
    END IF;
  ELSIF v_live.phase IN ('round2-selection', 'round3-selection') THEN
    IF v_live.current_asker_user_id = p_player_id THEN
      PERFORM begin_selection_turn(p_room_id, v_live.phase, v_live.current_round::smallint);
    ELSIF v_live.current_target_user_id = p_player_id THEN
      UPDATE game_live_state SET current_target_user_id = NULL, updated_at = now() WHERE room_id = p_room_id;
    END IF;
  ELSIF voting_round_number(v_live.phase) IS NOT NULL THEN
    v_round := voting_round_number(v_live.phase);
    -- Votes for the departed player are void; those voters choose again.
    DELETE FROM game_votes WHERE room_id = p_room_id AND round_number = v_round
      AND p_player_id IN (voter_user_id, suspect_user_id);
    IF (SELECT count(*) FROM game_votes WHERE room_id = p_room_id AND round_number = v_round) >= v_players THEN
      PERFORM complete_voting_round(p_room_id, v_live.phase);
    END IF;
  END IF;
END;
$$;
