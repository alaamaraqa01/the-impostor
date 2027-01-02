-- MAFIA: everything a player's device can ask for or do. Each function checks who is asking.

CREATE FUNCTION public.mafia_start(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_room rooms%ROWTYPE;
  s mafia_settings%ROWTYPE;
  v_phase text;
  v_count integer;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL OR v_room.game_mode <> 'mafia' THEN
    RAISE EXCEPTION 'Room not found';
  END IF;
  IF v_room.host_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the host can start the game';
  END IF;
  SELECT phase INTO v_phase FROM mafia_matches WHERE room_id = p_room_id;
  IF v_phase <> 'results' THEN
    RAISE EXCEPTION 'The current game is not finished';
  END IF;
  SELECT * INTO s FROM mafia_settings WHERE room_id = p_room_id;
  SELECT count(*) INTO v_count FROM players WHERE room_id = p_room_id;
  IF v_count <> s.mafia_count + s.doctor_count + s.investigator_count + s.citizen_count THEN
    RAISE EXCEPTION 'The number of roles must equal the number of players';
  END IF;
  -- Another match straight from the results needs no second round of "ready".
  IF v_phase IS NULL AND EXISTS (SELECT 1 FROM players WHERE room_id = p_room_id AND NOT is_ready) THEN
    RAISE EXCEPTION 'Everyone must be ready';
  END IF;

  DELETE FROM mafia_votes WHERE room_id = p_room_id;
  DELETE FROM mafia_night_actions WHERE room_id = p_room_id;
  DELETE FROM mafia_players WHERE room_id = p_room_id;
  DELETE FROM mafia_matches WHERE room_id = p_room_id;

  INSERT INTO mafia_players(room_id, user_id, seat, display_name, character_id, role)
  SELECT p_room_id, d.user_id, d.seat, d.display_name, d.character_id, CASE
      WHEN d.card <= s.mafia_count THEN 'mafia'
      WHEN d.card <= s.mafia_count + s.doctor_count THEN 'doctor'
      WHEN d.card <= s.mafia_count + s.doctor_count + s.investigator_count THEN 'investigator'
      ELSE 'citizen' END
  FROM (SELECT p.*, row_number() OVER (ORDER BY joined_at, user_id) AS seat, row_number() OVER (ORDER BY random()) AS card
        FROM players p WHERE room_id = p_room_id) d;

  INSERT INTO mafia_matches(room_id, match_number, phase, phase_ends_at)
  VALUES (p_room_id, 1 + COALESCE((SELECT max(match_number) FROM mafia_history WHERE room_id = p_room_id), 0),
          'role-reveal', now() + interval '60 seconds');
  UPDATE players SET is_ready = false WHERE room_id = p_room_id;
  PERFORM mafia_set_status(p_room_id, 'playing');
END;
$$;

CREATE FUNCTION public.mafia_back_to_lobby(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_host uuid;
BEGIN
  SELECT host_id INTO v_host FROM rooms WHERE id = p_room_id AND game_mode = 'mafia' FOR UPDATE;
  IF v_host IS DISTINCT FROM auth.uid() OR v_host IS NULL THEN
    RAISE EXCEPTION 'Only the host can return to the lobby';
  END IF;
  IF EXISTS (SELECT 1 FROM mafia_matches WHERE room_id = p_room_id AND phase <> 'results') THEN
    RAISE EXCEPTION 'The current game is not finished';
  END IF;
  DELETE FROM mafia_votes WHERE room_id = p_room_id;
  DELETE FROM mafia_night_actions WHERE room_id = p_room_id;
  DELETE FROM mafia_players WHERE room_id = p_room_id;
  DELETE FROM mafia_matches WHERE room_id = p_room_id;
  PERFORM mafia_set_status(p_room_id, 'waiting');
END;
$$;

CREATE FUNCTION public.mafia_confirm_role(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM lock_room(p_room_id);
  UPDATE mafia_players SET confirmed = true WHERE room_id = p_room_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  IF EXISTS (SELECT 1 FROM mafia_matches WHERE room_id = p_room_id AND phase = 'role-reveal') THEN
    PERFORM mafia_advance_if_complete(p_room_id);
  END IF;
END;
$$;

-- The night choice of the Mafia, the Doctor or the Investigator, depending on whose turn it is.
CREATE FUNCTION public.mafia_night_action(p_room_id uuid, p_target_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m mafia_matches%ROWTYPE;
  s mafia_settings%ROWTYPE;
  v_me mafia_players%ROWTYPE;
  v_target mafia_players%ROWTYPE;
  v_kind text;
BEGIN
  PERFORM lock_room(p_room_id);
  SELECT * INTO m FROM mafia_matches WHERE room_id = p_room_id;
  SELECT * INTO s FROM mafia_settings WHERE room_id = p_room_id;
  SELECT * INTO v_me FROM mafia_players WHERE room_id = p_room_id AND user_id = auth.uid();
  v_kind := CASE
    WHEN m.phase = 'mafia-pick' AND v_me.role = 'mafia' THEN 'kill'
    WHEN m.phase = 'doctor-pick' AND v_me.role = 'doctor' THEN 'protect'
    WHEN m.phase = 'investigator-pick' AND v_me.role = 'investigator' THEN 'investigate' END;
  -- One answer for every reason, so a refusal reveals nothing.
  IF v_kind IS NULL OR v_me.alive IS NOT TRUE OR now() > m.phase_ends_at THEN
    RAISE EXCEPTION 'You cannot act now';
  END IF;
  SELECT * INTO v_target FROM mafia_players WHERE room_id = p_room_id AND user_id = p_target_id AND alive;
  IF v_target.user_id IS NULL THEN
    RAISE EXCEPTION 'Choose a living player';
  END IF;

  IF v_kind = 'kill' AND v_target.role = 'mafia' THEN
    RAISE EXCEPTION 'The Mafia cannot choose one of its own';
  ELSIF v_kind = 'protect' AND v_target.user_id = v_me.user_id AND NOT s.doctor_self THEN
    RAISE EXCEPTION 'The Doctor cannot protect themselves in this game';
  ELSIF v_kind = 'protect' AND NOT s.doctor_repeat AND EXISTS (
    SELECT 1 FROM mafia_night_actions WHERE room_id = p_room_id AND round = m.round - 1 AND actor_id = v_me.user_id
      AND kind = 'protect' AND target_id = v_target.user_id) THEN
    RAISE EXCEPTION 'You protected this player last night. Choose someone else';
  ELSIF v_kind = 'investigate' AND v_target.user_id = v_me.user_id THEN
    RAISE EXCEPTION 'Choose another player';
  ELSIF v_kind = 'investigate' AND EXISTS (
    SELECT 1 FROM mafia_night_actions WHERE room_id = p_room_id AND round = m.round AND actor_id = v_me.user_id) THEN
    RAISE EXCEPTION 'You have already investigated someone tonight';
  END IF;

  INSERT INTO mafia_night_actions(room_id, round, actor_id, kind, target_id, result)
  VALUES (p_room_id, m.round, v_me.user_id, v_kind, v_target.user_id,
          CASE WHEN v_kind = 'investigate' THEN v_target.role = 'mafia' END)
  ON CONFLICT (room_id, round, actor_id) DO UPDATE SET target_id = EXCLUDED.target_id;
END;
$$;

-- Checks that this player may speak in a discussion that is still running. The caller holds the room lock.
CREATE FUNCTION public.mafia_check_talking(p_room_id uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM mafia_players WHERE room_id = p_room_id AND user_id = auth.uid() AND alive) THEN
    RAISE EXCEPTION 'Only living players can change the discussion';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM mafia_matches
                 WHERE room_id = p_room_id AND phase IN ('discussion', 'revote-talk') AND now() <= phase_ends_at) THEN
    RAISE EXCEPTION 'The discussion is already over';
  END IF;
END;
$$;

-- 30 more seconds, once per player in each discussion. Asking for time also means: not done talking.
CREATE FUNCTION public.mafia_add_time(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM lock_room(p_room_id);
  PERFORM mafia_check_talking(p_room_id);
  UPDATE mafia_matches
  SET phase_ends_at = phase_ends_at + interval '30 seconds', extended = extended || auth.uid(),
      done = array_remove(done, auth.uid()), version = version + 1
  WHERE room_id = p_room_id AND auth.uid() <> ALL (extended);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'You have already added time to this discussion';
  END IF;
END;
$$;

-- "I am done talking", or back again. The vote starts when everybody is done.
CREATE FUNCTION public.mafia_done_talking(p_room_id uuid, p_done boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM lock_room(p_room_id);
  PERFORM mafia_check_talking(p_room_id);
  UPDATE mafia_matches
  SET done = array_remove(done, auth.uid()) || CASE WHEN p_done THEN ARRAY[auth.uid()] ELSE '{}'::uuid[] END, version = version + 1
  WHERE room_id = p_room_id;
  PERFORM mafia_advance_if_complete(p_room_id);
END;
$$;

-- p_round and p_phase say which vote the player was looking at, so a late tap never counts in the next one.
CREATE FUNCTION public.mafia_vote(p_room_id uuid, p_target_id uuid, p_round integer, p_phase text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m mafia_matches%ROWTYPE;
BEGIN
  PERFORM lock_room(p_room_id);
  SELECT * INTO m FROM mafia_matches WHERE room_id = p_room_id;
  IF m.phase IS NULL OR m.phase NOT IN ('voting', 'revoting') OR m.phase <> p_phase OR m.round <> p_round
     OR now() > m.phase_ends_at THEN
    RAISE EXCEPTION 'That vote has already closed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM mafia_players WHERE room_id = p_room_id AND user_id = auth.uid() AND alive) THEN
    RAISE EXCEPTION 'Only living players can vote';
  END IF;
  IF p_target_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot vote for yourself';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM mafia_players WHERE room_id = p_room_id AND user_id = p_target_id AND alive)
     OR (m.phase = 'revoting' AND p_target_id <> ALL (m.candidates)) THEN
    RAISE EXCEPTION 'This player cannot be chosen';
  END IF;

  INSERT INTO mafia_votes(room_id, round, ballot, voter_id, target_id)
  VALUES (p_room_id, m.round, CASE m.phase WHEN 'voting' THEN 1 ELSE 2 END, auth.uid(), p_target_id)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'You have already voted';
  END IF;
  PERFORM mafia_advance_if_complete(p_room_id);
END;
$$;

-- Everything this player may know, and nothing else. Devices call it on every change and every few seconds,
-- so it also notes who is connected and moves the match on when time is up. No device has to be "the server".
CREATE FUNCTION public.mafia_get_state(p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room rooms%ROWTYPE;
  m mafia_matches%ROWTYPE;
  s mafia_settings%ROWTYPE;
  v_me mafia_players%ROWTYPE;
  v_ballot smallint;
  v_over boolean;
  v_team boolean;
  v_result jsonb;
BEGIN
  IF v_uid IS NULL OR NOT is_room_member(p_room_id) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  INSERT INTO mafia_presence AS p (room_id, user_id) VALUES (p_room_id, v_uid)
  ON CONFLICT (room_id, user_id) DO UPDATE SET last_seen = now() WHERE p.last_seen < now() - interval '3 seconds';

  SELECT * INTO m FROM mafia_matches WHERE room_id = p_room_id;
  IF m.phase <> 'results' AND (now() >= m.phase_ends_at OR EXISTS (
       SELECT 1 FROM mafia_players p WHERE p.room_id = p_room_id AND p.alive
         AND NOT EXISTS (SELECT 1 FROM players o WHERE o.room_id = p_room_id AND o.user_id = p.user_id))) THEN
    PERFORM lock_room(p_room_id);
    PERFORM mafia_settle_departures(p_room_id);
    IF EXISTS (SELECT 1 FROM mafia_matches WHERE room_id = p_room_id AND phase <> 'results' AND now() >= phase_ends_at) THEN
      PERFORM mafia_advance(p_room_id);
    END IF;
    SELECT * INTO m FROM mafia_matches WHERE room_id = p_room_id;
  END IF;

  SELECT * INTO v_room FROM rooms WHERE id = p_room_id;
  SELECT * INTO s FROM mafia_settings WHERE room_id = p_room_id;
  v_result := jsonb_build_object(
    'now', clock_timestamp(), 'hostId', v_room.host_id, 'hostOnline', mafia_is_online(p_room_id, v_room.host_id),
    'settings', to_jsonb(s) - 'room_id',
    'wins', (SELECT jsonb_build_object('mafia', count(*) FILTER (WHERE winner = 'mafia'),
                                       'citizens', count(*) FILTER (WHERE winner = 'citizens'))
             FROM mafia_history WHERE room_id = p_room_id));

  IF m.room_id IS NULL THEN
    RETURN v_result || jsonb_build_object('match', NULL, 'me', NULL, 'players', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', user_id, 'name', display_name, 'characterId', character_id,
        'online', mafia_is_online(p_room_id, user_id), 'ready', is_ready, 'alive', true) ORDER BY joined_at, user_id), '[]')
      FROM players WHERE room_id = p_room_id));
  END IF;

  SELECT * INTO v_me FROM mafia_players WHERE room_id = p_room_id AND user_id = v_uid;
  v_over := m.phase = 'results';
  -- The Mafia meets in the first night, not before.
  v_team := COALESCE(v_me.role = 'mafia', false) AND m.phase <> 'role-reveal' AND NOT (m.round = 1 AND m.phase = 'night-close');
  v_ballot := CASE m.phase WHEN 'voting' THEN 1 WHEN 'revoting' THEN 2 END;

  RETURN v_result || jsonb_build_object(
    'match', jsonb_build_object('number', m.match_number, 'phase', m.phase, 'round', m.round, 'startedAt', m.phase_started_at,
      'endsAt', m.phase_ends_at, 'candidates', m.candidates, 'event', m.event, 'winner', m.winner,
      'done', to_jsonb(m.done), 'extended', to_jsonb(m.extended)),
    'me', jsonb_build_object('role', v_me.role, 'alive', v_me.alive, 'confirmed', v_me.confirmed,
      'vote', (SELECT target_id FROM mafia_votes WHERE room_id = p_room_id AND round = m.round AND ballot = v_ballot AND voter_id = v_uid),
      'target', (SELECT target_id FROM mafia_night_actions WHERE room_id = p_room_id AND round = m.round AND actor_id = v_uid),
      'lastProtected', (SELECT target_id FROM mafia_night_actions
        WHERE room_id = p_room_id AND round = m.round - 1 AND actor_id = v_uid AND kind = 'protect'),
      'findings', (SELECT COALESCE(jsonb_agg(jsonb_build_object('round', round, 'userId', target_id, 'isMafia', result) ORDER BY round), '[]')
        FROM mafia_night_actions WHERE room_id = p_room_id AND actor_id = v_uid AND kind = 'investigate')),
    'players', (SELECT jsonb_agg(jsonb_build_object(
        'id', p.user_id, 'name', p.display_name, 'characterId', p.character_id, 'alive', p.alive,
        'online', mafia_is_online(p_room_id, p.user_id), 'ready', p.confirmed,
        'role', CASE WHEN v_over OR p.user_id = v_uid OR (v_team AND p.role = 'mafia') OR (s.reveal_role AND NOT p.alive) THEN p.role END,
        'diedRound', p.died_round, 'diedBy', p.died_by,
        'voted', v_ballot IS NOT NULL AND EXISTS (SELECT 1 FROM mafia_votes v
          WHERE v.room_id = p_room_id AND v.round = m.round AND v.ballot = v_ballot AND v.voter_id = p.user_id),
        -- Teammates see each other's choice while they agree on a target.
        'pick', CASE WHEN v_team AND v_me.alive AND p.role = 'mafia' AND m.phase = 'mafia-pick' THEN
          (SELECT target_id FROM mafia_night_actions a WHERE a.room_id = p_room_id AND a.round = m.round AND a.actor_id = p.user_id) END,
        'stats', CASE WHEN v_over THEN jsonb_build_object(
          'votes', (SELECT count(*) FROM mafia_votes v WHERE v.room_id = p_room_id AND v.voter_id = p.user_id AND NOT v.automatic),
          'hits', (SELECT count(*) FROM mafia_votes v JOIN mafia_players t ON t.room_id = v.room_id AND t.user_id = v.target_id
                   WHERE v.room_id = p_room_id AND v.voter_id = p.user_id AND NOT v.automatic AND t.role = 'mafia'),
          'successes', (SELECT count(*) FROM mafia_night_actions a WHERE a.room_id = p_room_id AND a.actor_id = p.user_id AND a.result)) END
      ) ORDER BY p.seat) FROM mafia_players p WHERE p.room_id = p_room_id));
END;
$$;
