-- MAFIA: creating a room, its settings, who is connected, leaving, and a host who disappears.

-- Online and Mafia rooms have voice. Living players' devices ignore the voices of eliminated players.
CREATE OR REPLACE FUNCTION public.can_join_voice(p_room_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT is_room_member(p_room_id)
     AND EXISTS (SELECT 1 FROM rooms WHERE id = p_room_id AND game_mode IN ('online', 'mafia'));
$$;

CREATE FUNCTION public.mafia_is_online(p_room_id uuid, p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM mafia_presence
                 WHERE room_id = p_room_id AND user_id = p_user_id AND last_seen > now() - interval '20 seconds');
$$;

-- The only way to change a Mafia room's status. The guards below refuse every other one.
CREATE FUNCTION public.mafia_set_status(p_room_id uuid, p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM set_config('mafia.engine', 'on', true);
  UPDATE rooms SET status = p_status WHERE id = p_room_id;
  PERFORM set_config('mafia.engine', 'off', true);
END;
$$;

-- The Impostor's start_game and play_again must not touch a Mafia room.
CREATE FUNCTION public.mafia_guard_room() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_setting('mafia.engine', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'This is a Mafia room';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER mafia_guard_room BEFORE UPDATE ON public.rooms FOR EACH ROW
  WHEN (NEW.game_mode = 'mafia' AND NEW.status IS DISTINCT FROM OLD.status) EXECUTE FUNCTION public.mafia_guard_room();

-- The host plays too, so during a match they may only remove somebody who has lost the connection.
CREATE FUNCTION public.mafia_guard_seat() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.user_id IS DISTINCT FROM auth.uid()
     AND EXISTS (SELECT 1 FROM rooms WHERE id = OLD.room_id AND game_mode = 'mafia' AND status = 'playing')
     AND EXISTS (SELECT 1 FROM mafia_matches WHERE room_id = OLD.room_id AND phase <> 'results')
     AND mafia_is_online(OLD.room_id, OLD.user_id) THEN
    RAISE EXCEPTION 'A connected player cannot be removed during a match';
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER mafia_guard_seat BEFORE DELETE ON public.players FOR EACH ROW EXECUTE FUNCTION public.mafia_guard_seat();

-- No signals at night, and none from eliminated players.
CREATE FUNCTION public.mafia_guard_reaction() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_phase text;
BEGIN
  SELECT phase INTO v_phase FROM mafia_matches WHERE room_id = NEW.room_id;
  IF v_phase IS NOT NULL AND v_phase <> 'results' AND (
       v_phase NOT IN ('discussion', 'revote-talk', 'voting', 'revoting', 'vote-result')
       OR NOT EXISTS (SELECT 1 FROM mafia_players WHERE room_id = NEW.room_id AND user_id = NEW.user_id AND alive)) THEN
    RAISE EXCEPTION 'Reactions are off right now';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER mafia_guard_reaction BEFORE INSERT ON public.game_reactions
  FOR EACH ROW EXECUTE FUNCTION public.mafia_guard_reaction();

CREATE FUNCTION public.mafia_store_settings(p_room_id uuid, p_settings jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s mafia_settings%ROWTYPE := jsonb_populate_record(NULL::mafia_settings, p_settings);
  v_total integer;
  v_seated integer;
BEGIN
  s.room_id := p_room_id;
  v_total := s.mafia_count + s.doctor_count + s.investigator_count + s.citizen_count;
  IF v_total IS NULL OR v_total NOT BETWEEN 4 AND 20 OR s.mafia_count < 1
     OR LEAST(s.doctor_count, s.investigator_count, s.citizen_count) < 0 THEN
    RAISE EXCEPTION 'Mafia needs 4 to 20 players and at least 1 Mafia';
  END IF;
  IF s.mafia_count >= v_total - s.mafia_count THEN
    RAISE EXCEPTION 'The Mafia must be fewer than the other players';
  END IF;
  SELECT count(*) INTO v_seated FROM players WHERE room_id = p_room_id;
  IF v_total < v_seated THEN
    RAISE EXCEPTION 'There are more players in the room than roles';
  END IF;

  DELETE FROM mafia_settings WHERE room_id = p_room_id;
  INSERT INTO mafia_settings SELECT s.*;
  -- One seat per role, so the room is full exactly when every role has a player.
  UPDATE rooms SET max_players = v_total WHERE id = p_room_id;
EXCEPTION WHEN check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'These Mafia settings are not allowed';
END;
$$;

CREATE FUNCTION public.mafia_create_room(p_display_name text, p_settings jsonb)
RETURNS TABLE(room_id uuid, room_code text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  SELECT c.room_id, c.room_code INTO r FROM create_configured_room(p_display_name, 'online', 20, 1, 1) c;
  UPDATE rooms SET game_mode = 'mafia' WHERE id = r.room_id;
  PERFORM mafia_store_settings(r.room_id, p_settings);
  RETURN QUERY SELECT r.room_id, r.room_code;
END;
$$;

CREATE FUNCTION public.mafia_save_settings(p_room_id uuid, p_settings jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_room rooms%ROWTYPE;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.host_id IS DISTINCT FROM auth.uid() OR v_room.id IS NULL THEN
    RAISE EXCEPTION 'Only the host can change settings';
  END IF;
  IF v_room.game_mode <> 'mafia' OR v_room.status <> 'waiting' THEN
    RAISE EXCEPTION 'Settings can only change in the lobby';
  END IF;
  PERFORM mafia_store_settings(p_room_id, p_settings);
END;
$$;

-- The host role passes on, so one person leaving never closes the game for the others.
CREATE FUNCTION public.mafia_leave(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room rooms%ROWTYPE;
  v_next uuid;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL OR v_room.game_mode <> 'mafia' OR NOT is_room_member(p_room_id) THEN
    RETURN;
  END IF;
  DELETE FROM players WHERE room_id = p_room_id AND user_id = v_uid;
  DELETE FROM mafia_presence WHERE room_id = p_room_id AND user_id = v_uid;
  IF v_room.host_id = v_uid THEN
    SELECT user_id INTO v_next FROM players WHERE room_id = p_room_id
    ORDER BY mafia_is_online(p_room_id, user_id) DESC, joined_at LIMIT 1;
    IF v_next IS NULL THEN
      DELETE FROM rooms WHERE id = p_room_id;
      RETURN;
    END IF;
    UPDATE rooms SET host_id = v_next WHERE id = p_room_id;
  END IF;
  PERFORM mafia_settle_departures(p_room_id);
END;
$$;

CREATE FUNCTION public.mafia_claim_host(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_room rooms%ROWTYPE;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.game_mode IS DISTINCT FROM 'mafia'
     OR NOT EXISTS (SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  IF mafia_is_online(p_room_id, v_room.host_id) THEN
    RAISE EXCEPTION 'The host is still connected';
  END IF;
  UPDATE rooms SET host_id = auth.uid() WHERE id = p_room_id;
END;
$$;
