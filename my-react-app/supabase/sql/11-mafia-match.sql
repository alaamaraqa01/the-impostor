-- MAFIA: the game itself. Nothing in this file can be called from the browser.
-- A match moves through mafia_matches.phase. Each phase has a deadline by the server's clock.

CREATE FUNCTION public.mafia_enter(p_room_id uuid, p_phase text, p_seconds integer, p_event jsonb DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE mafia_matches
  SET phase = p_phase, phase_started_at = now(), phase_ends_at = now() + make_interval(secs => p_seconds),
      event = COALESCE(p_event, event), done = '{}', extended = '{}', version = version + 1
  WHERE room_id = p_room_id;
$$;

CREATE FUNCTION public.mafia_winner(p_room_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN count(*) FILTER (WHERE role = 'mafia') = 0 THEN 'citizens'
    WHEN count(*) FILTER (WHERE role = 'mafia') >= count(*) FILTER (WHERE role <> 'mafia') THEN 'mafia'
  END FROM mafia_players WHERE room_id = p_room_id AND alive;
$$;

CREATE FUNCTION public.mafia_finish(p_room_id uuid, p_winner text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE mafia_matches SET winner = p_winner WHERE room_id = p_room_id;
  PERFORM mafia_enter(p_room_id, 'results', NULL);
  INSERT INTO mafia_history(room_id, match_number, winner, rounds, players)
  SELECT p_room_id, m.match_number, p_winner, m.round,
    (SELECT jsonb_agg(jsonb_build_object('id', user_id, 'name', display_name, 'role', role, 'alive', alive) ORDER BY seat)
     FROM mafia_players WHERE room_id = p_room_id)
  FROM mafia_matches m WHERE m.room_id = p_room_id
  ON CONFLICT DO NOTHING;
END;
$$;

-- Marks a player dead. Returns what everybody may know about it.
CREATE FUNCTION public.mafia_eliminate(p_room_id uuid, p_user_id uuid, p_by text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role text; v_reveal boolean;
BEGIN
  UPDATE mafia_players SET alive = false, died_by = p_by,
    died_round = (SELECT round FROM mafia_matches WHERE room_id = p_room_id)
  WHERE room_id = p_room_id AND user_id = p_user_id AND alive RETURNING role INTO v_role;
  SELECT reveal_role INTO v_reveal FROM mafia_settings WHERE room_id = p_room_id;
  RETURN jsonb_build_object('userId', p_user_id, 'role', CASE WHEN v_reveal THEN v_role END);
END;
$$;

-- Does the night wait for this role? A role whose players are all dead is still called when roles stay hidden:
-- skipping it would tell the whole room.
CREATE FUNCTION public.mafia_role_is_called(p_room_id uuid, p_role text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM mafia_players p JOIN mafia_settings s USING (room_id)
                 WHERE p.room_id = p_room_id AND p.role = p_role AND (p.alive OR NOT s.reveal_role));
$$;

CREATE FUNCTION public.mafia_resolve_night(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_round smallint;
  v_targets uuid[];
  v_victim uuid;
  v_event jsonb;
BEGIN
  SELECT round INTO v_round FROM mafia_matches WHERE room_id = p_room_id;
  IF v_round = 1 THEN
    PERFORM mafia_enter(p_room_id, 'night-result', 5, '{"type": "first-night"}');
    RETURN;
  END IF;

  SELECT array_agg(DISTINCT a.target_id) INTO v_targets
  FROM mafia_night_actions a JOIN mafia_players p ON p.room_id = a.room_id AND p.user_id = a.actor_id AND p.alive
  WHERE a.room_id = p_room_id AND a.round = v_round AND a.kind = 'kill';

  -- Everybody in the Mafia must want the same target. Only a disconnected member is not waited for.
  IF cardinality(v_targets) = 1 AND NOT EXISTS (
    SELECT 1 FROM mafia_players p
    WHERE p.room_id = p_room_id AND p.role = 'mafia' AND p.alive AND mafia_is_online(p_room_id, p.user_id)
      AND NOT EXISTS (SELECT 1 FROM mafia_night_actions a
                      WHERE a.room_id = p_room_id AND a.round = v_round AND a.actor_id = p.user_id)) THEN
    SELECT user_id INTO v_victim FROM mafia_players
    WHERE room_id = p_room_id AND user_id = v_targets[1] AND alive;
  END IF;

  IF v_victim IS NOT NULL THEN
    UPDATE mafia_night_actions a SET result = true
    WHERE a.room_id = p_room_id AND a.round = v_round AND a.kind = 'protect' AND a.target_id = v_victim
      AND EXISTS (SELECT 1 FROM mafia_players p WHERE p.room_id = p_room_id AND p.user_id = a.actor_id AND p.alive);
    IF NOT FOUND THEN
      v_event := mafia_eliminate(p_room_id, v_victim, 'night') || '{"type": "night-kill"}';
    END IF;
  END IF;
  PERFORM mafia_enter(p_room_id, 'night-result', 8, COALESCE(v_event, '{"type": "night-saved"}'));
END;
$$;

-- Counts the secret ballots. Voting is mandatory: whoever did not vote in time gets a random vote.
CREATE FUNCTION public.mafia_close_vote(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m mafia_matches%ROWTYPE;
  v_ballot smallint;
  v_tally jsonb;
  v_automatic integer;
  v_top uuid[];
  v_random boolean := false;
  v_event jsonb;
BEGIN
  SELECT * INTO m FROM mafia_matches WHERE room_id = p_room_id;
  v_ballot := CASE m.phase WHEN 'voting' THEN 1 ELSE 2 END;

  INSERT INTO mafia_votes(room_id, round, ballot, voter_id, target_id, automatic)
  SELECT p_room_id, m.round, v_ballot, p.user_id, t.user_id, true
  FROM mafia_players p
  CROSS JOIN LATERAL (
    SELECT o.user_id FROM mafia_players o
    WHERE o.room_id = p_room_id AND o.alive AND o.user_id <> p.user_id AND (v_ballot = 1 OR o.user_id = ANY (m.candidates))
    ORDER BY random() LIMIT 1) t
  WHERE p.room_id = p_room_id AND p.alive
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_automatic = ROW_COUNT;

  WITH counted AS (
    SELECT target_id, count(*) AS votes FROM mafia_votes
    WHERE room_id = p_room_id AND round = m.round AND ballot = v_ballot GROUP BY target_id)
  SELECT jsonb_agg(jsonb_build_object('userId', target_id, 'votes', votes) ORDER BY votes DESC, target_id),
         array_agg(target_id ORDER BY random()) FILTER (WHERE votes = (SELECT max(votes) FROM counted))
  INTO v_tally, v_top FROM counted;
  v_event := jsonb_build_object('tally', v_tally, 'automatic', v_automatic);

  IF cardinality(v_top) > 1 AND v_ballot = 1 THEN
    UPDATE mafia_matches SET candidates = v_top WHERE room_id = p_room_id;
    PERFORM mafia_enter(p_room_id, 'vote-result', 6, v_event || '{"type": "tie"}');
    RETURN;
  END IF;
  IF cardinality(v_top) > 1 THEN
    -- The first day always ends with an elimination, whatever the rule says.
    IF m.round > 1 AND (SELECT tie_rule FROM mafia_settings WHERE room_id = p_room_id) = 'nobody' THEN
      PERFORM mafia_enter(p_room_id, 'vote-result', 7, v_event || '{"type": "vote-nobody"}');
      RETURN;
    END IF;
    v_random := true;
  END IF;
  PERFORM mafia_enter(p_room_id, 'vote-result', 9, v_event || mafia_eliminate(p_room_id, v_top[1], 'vote')
    || jsonb_build_object('type', 'vote-kill', 'random', v_random));
END;
$$;

-- Moves the match one phase on.
CREATE FUNCTION public.mafia_advance(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m mafia_matches%ROWTYPE;
  s mafia_settings%ROWTYPE;
  v_winner text;
  v_next text := NULL;
BEGIN
  SELECT * INTO m FROM mafia_matches WHERE room_id = p_room_id FOR UPDATE;
  SELECT * INTO s FROM mafia_settings WHERE room_id = p_room_id;

  IF m.phase IN ('night-result', 'vote-result') AND m.event ->> 'type' <> 'tie' THEN
    v_winner := mafia_winner(p_room_id);
    IF v_winner IS NOT NULL THEN
      PERFORM mafia_finish(p_room_id, v_winner);
      RETURN;
    END IF;
  END IF;

  CASE m.phase
    WHEN 'role-reveal' THEN v_next := 'night';
    WHEN 'night-close' THEN
      IF m.round = 1 THEN PERFORM mafia_enter(p_room_id, 'mafia-meet', 10);
      ELSE PERFORM mafia_enter(p_room_id, 'mafia-pick', s.night_seconds); END IF;
    WHEN 'mafia-meet', 'mafia-pick' THEN PERFORM mafia_enter(p_room_id, 'mafia-close', 3);
    -- The Doctor rests on the first night: nobody can die.
    WHEN 'mafia-close' THEN
      v_next := CASE WHEN m.round > 1 AND mafia_role_is_called(p_room_id, 'doctor') THEN 'doctor' ELSE 'investigator' END;
    WHEN 'doctor-pick' THEN PERFORM mafia_enter(p_room_id, 'doctor-close', 3);
    WHEN 'doctor-close' THEN v_next := 'investigator';
    WHEN 'investigator-pick' THEN PERFORM mafia_enter(p_room_id, 'investigator-close', 3);
    WHEN 'investigator-close' THEN PERFORM mafia_resolve_night(p_room_id);
    WHEN 'night-result' THEN PERFORM mafia_enter(p_room_id, 'discussion', s.discussion_seconds);
    WHEN 'discussion' THEN PERFORM mafia_enter(p_room_id, 'voting', s.voting_seconds);
    WHEN 'voting', 'revoting' THEN PERFORM mafia_close_vote(p_room_id);
    WHEN 'vote-result' THEN
      IF m.event ->> 'type' = 'tie' THEN PERFORM mafia_enter(p_room_id, 'revote-talk', 15);
      ELSE v_next := 'night'; END IF;
    WHEN 'revote-talk' THEN PERFORM mafia_enter(p_room_id, 'revoting', s.revote_seconds);
    ELSE NULL; -- results: only the host moves on
  END CASE;

  IF v_next = 'night' THEN
    UPDATE mafia_matches SET round = round + 1, candidates = NULL WHERE room_id = p_room_id;
    PERFORM mafia_enter(p_room_id, 'night-close', 3);
  ELSIF v_next = 'doctor' THEN
    PERFORM mafia_enter(p_room_id, 'doctor-pick', s.night_seconds);
  ELSIF v_next = 'investigator' THEN
    IF mafia_role_is_called(p_room_id, 'investigator') THEN
      PERFORM mafia_enter(p_room_id, 'investigator-pick', s.night_seconds);
    ELSE
      PERFORM mafia_resolve_night(p_room_id);
    END IF;
  END IF;
END;
$$;

-- Ends a phase that waits for everybody as soon as everybody is done.
CREATE FUNCTION public.mafia_advance_if_complete(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m mafia_matches%ROWTYPE;
BEGIN
  SELECT * INTO m FROM mafia_matches WHERE room_id = p_room_id;
  IF (m.phase = 'role-reveal' AND NOT EXISTS (
        SELECT 1 FROM mafia_players WHERE room_id = p_room_id AND alive AND NOT confirmed))
     OR (m.phase IN ('voting', 'revoting') AND NOT EXISTS (
        SELECT 1 FROM mafia_players p WHERE p.room_id = p_room_id AND p.alive AND NOT EXISTS (
          SELECT 1 FROM mafia_votes v WHERE v.room_id = p_room_id AND v.round = m.round AND v.voter_id = p.user_id
            AND v.ballot = CASE m.phase WHEN 'voting' THEN 1 ELSE 2 END)))
     -- A discussion ends early when every living player is done talking. Only a disconnected player is not waited for.
     OR (m.phase IN ('discussion', 'revote-talk') AND EXISTS (
        SELECT 1 FROM mafia_players WHERE room_id = p_room_id AND alive AND user_id = ANY (m.done)) AND NOT EXISTS (
        SELECT 1 FROM mafia_players p WHERE p.room_id = p_room_id AND p.alive AND p.user_id <> ALL (m.done)
          AND mafia_is_online(p_room_id, p.user_id))) THEN
    PERFORM mafia_advance(p_room_id);
  END IF;
END;
$$;

-- Somebody left the room or was removed: they are out of the match, and the match goes on.
CREATE FUNCTION public.mafia_settle_departures(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m mafia_matches%ROWTYPE;
  v_gone uuid[];
  v_id uuid;
  v_event jsonb;
BEGIN
  SELECT * INTO m FROM mafia_matches WHERE room_id = p_room_id FOR UPDATE;
  IF m.room_id IS NULL OR m.phase = 'results' THEN
    RETURN;
  END IF;
  v_gone := ARRAY(SELECT user_id FROM mafia_players p WHERE p.room_id = p_room_id AND p.alive
    AND NOT EXISTS (SELECT 1 FROM players o WHERE o.room_id = p_room_id AND o.user_id = p.user_id));
  IF cardinality(v_gone) = 0 THEN
    RETURN;
  END IF;

  FOREACH v_id IN ARRAY v_gone LOOP
    v_event := mafia_eliminate(p_room_id, v_id, 'left');
  END LOOP;
  UPDATE mafia_matches SET version = version + 1 WHERE room_id = p_room_id;
  IF mafia_winner(p_room_id) IS NOT NULL THEN
    PERFORM mafia_finish(p_room_id, mafia_winner(p_room_id));
    RETURN;
  END IF;

  IF m.phase IN ('voting', 'revoting') THEN
    -- Votes for somebody who left are void. Those voters choose again.
    DELETE FROM mafia_votes WHERE room_id = p_room_id AND round = m.round
      AND ballot = CASE m.phase WHEN 'voting' THEN 1 ELSE 2 END AND (voter_id = ANY (v_gone) OR target_id = ANY (v_gone));
  END IF;
  IF m.candidates && v_gone AND (m.phase IN ('revote-talk', 'revoting') OR (m.phase = 'vote-result' AND m.event ->> 'type' = 'tie')) THEN
    UPDATE mafia_matches SET candidates = ARRAY(SELECT c FROM unnest(m.candidates) c WHERE c <> ALL (v_gone))
    WHERE room_id = p_room_id RETURNING * INTO m;
    IF cardinality(m.candidates) < 2 THEN
      -- A tied player walked out: that settles the day.
      PERFORM mafia_enter(p_room_id, 'vote-result', 7, v_event || '{"type": "vote-left"}');
      RETURN;
    END IF;
  END IF;
  PERFORM mafia_advance_if_complete(p_room_id);
END;
$$;
