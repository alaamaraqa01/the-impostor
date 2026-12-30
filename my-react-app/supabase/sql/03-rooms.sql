-- Creating, joining and leaving rooms, room settings, and Pass & Play seats.

CREATE OR REPLACE FUNCTION public.is_room_member(p_room_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM rooms WHERE id = p_room_id AND host_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.resolve_actor(p_room_id uuid, p_actor_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_mode text;
  v_host uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT game_mode, host_id INTO v_mode, v_host
  FROM rooms WHERE id = p_room_id;

  IF v_mode IS NULL THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  IF v_mode = 'pass_play' THEN
    IF v_host <> v_uid THEN
      RAISE EXCEPTION 'Only the host device can act in Pass & Play';
    END IF;
    IF p_actor_id IS NULL THEN
      RAISE EXCEPTION 'Pass & Play actions require the current player';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = p_actor_id
    ) THEN
      RAISE EXCEPTION 'Unknown Pass & Play player';
    END IF;
    RETURN p_actor_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = v_uid
  ) AND v_host <> v_uid THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;

  RETURN v_uid;
END;
$$;

-- Every action takes this lock first, so simultaneous actions in a room run one at a time.
CREATE OR REPLACE FUNCTION public.lock_room(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.server_now()
RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT now(); $$;

CREATE OR REPLACE FUNCTION public.create_configured_room(
  p_display_name text,
  p_game_mode text,
  p_max_players integer,
  p_impostor_count integer,
  p_games_count integer
)
RETURNS TABLE(room_id uuid, room_code text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text;
  v_id uuid;
  v_attempt integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF length(trim(p_display_name)) < 2 THEN
    RAISE EXCEPTION 'Name is too short';
  END IF;
  IF p_game_mode NOT IN ('online', 'local', 'pass_play') THEN
    RAISE EXCEPTION 'Invalid game mode';
  END IF;
  IF p_max_players < 3 OR p_max_players > 20 THEN
    RAISE EXCEPTION 'Room capacity must be between 3 and 20';
  END IF;
  IF p_impostor_count < 1 OR p_impostor_count > p_max_players - 2 THEN
    RAISE EXCEPTION 'Impostor count must leave at least two normal players';
  END IF;
  IF p_games_count < 1 OR p_games_count > 10 THEN
    RAISE EXCEPTION 'Number of games must be between 1 and 10';
  END IF;

  LOOP
    v_attempt := v_attempt + 1;
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    BEGIN
      INSERT INTO rooms(
        code, host_id, status, game_mode, max_players, impostor_count, games_count,
        current_game_number, session_complete
      ) VALUES (
        v_code, v_uid, 'waiting', p_game_mode, p_max_players, p_impostor_count, p_games_count, 0, false
      )
      RETURNING id INTO v_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 8 THEN
        RAISE EXCEPTION 'Could not generate a unique room code';
      END IF;
    END;
  END LOOP;

  INSERT INTO players(room_id, user_id, display_name, is_ready, character_id)
  VALUES (v_id, v_uid, trim(p_display_name), p_game_mode = 'pass_play', 'mask');

  room_id := v_id;
  room_code := v_code;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_room(p_code text, p_display_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room rooms%ROWTYPE;
  v_name text := btrim(regexp_replace(COALESCE(p_display_name, ''), '\s+', ' ', 'g'));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_room FROM rooms WHERE code = upper(btrim(p_code)) FOR UPDATE;
  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'Room not found or game already started';
  END IF;
  -- Reconnection: someone who already has a seat gets it back in any phase.
  IF v_room.host_id = v_uid OR EXISTS (SELECT 1 FROM players WHERE room_id = v_room.id AND user_id = v_uid) THEN
    RETURN v_room.id;
  END IF;
  IF v_room.status <> 'waiting' THEN
    RAISE EXCEPTION 'Room not found or game already started';
  END IF;
  IF v_room.game_mode = 'pass_play' THEN
    RAISE EXCEPTION 'Pass & Play rooms are joined on the host device';
  END IF;
  IF char_length(v_name) < 2 THEN
    RAISE EXCEPTION 'Name is too short';
  END IF;
  IF char_length(v_name) > 20 THEN
    RAISE EXCEPTION 'Name is too long';
  END IF;
  IF EXISTS (SELECT 1 FROM players WHERE room_id = v_room.id AND lower(display_name) = lower(v_name)) THEN
    RAISE EXCEPTION 'That name is already at the table';
  END IF;
  IF (SELECT count(*) FROM players WHERE room_id = v_room.id) >= v_room.max_players THEN
    RAISE EXCEPTION 'Room is full';
  END IF;

  INSERT INTO players(room_id, user_id, display_name, is_ready, character_id)
  VALUES (v_room.id, v_uid, v_name, false, 'mask');
  RETURN v_room.id;
END;
$$;

-- Same rule as before: when the host leaves, the room closes for everyone.
CREATE OR REPLACE FUNCTION public.leave_room(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_host uuid;
BEGIN
  SELECT host_id INTO v_host FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_host IS NULL THEN
    RETURN;
  END IF;
  IF v_host = v_uid THEN
    DELETE FROM rooms WHERE id = p_room_id;
    RETURN;
  END IF;
  DELETE FROM players WHERE room_id = p_room_id AND user_id = v_uid;
  IF FOUND THEN
    PERFORM resolve_departure(p_room_id, v_uid);
  END IF;
END;
$$;

-- Lets the host unblock a table when somebody has disappeared.
CREATE OR REPLACE FUNCTION public.remove_player(p_room_id uuid, p_player_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_room rooms%ROWTYPE;
BEGIN
  SELECT * INTO v_room FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.host_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the host can remove players';
  END IF;
  IF v_room.game_mode = 'pass_play' THEN
    RAISE EXCEPTION 'Pass & Play seats are removed in the lobby';
  END IF;
  IF p_player_id = v_room.host_id THEN
    RAISE EXCEPTION 'The host seat cannot be removed';
  END IF;
  DELETE FROM players WHERE room_id = p_room_id AND user_id = p_player_id;
  IF FOUND THEN
    PERFORM resolve_departure(p_room_id, p_player_id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_room(p_room_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM rooms WHERE id = p_room_id AND host_id = v_uid) THEN
    RAISE EXCEPTION 'Only the host can cancel the room';
  END IF;
  DELETE FROM rooms WHERE id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_ready(p_room_id uuid, p_ready boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM lock_room(p_room_id);
  IF NOT EXISTS (SELECT 1 FROM rooms WHERE id = p_room_id AND status = 'waiting') THEN
    RAISE EXCEPTION 'Readiness can only change in the lobby';
  END IF;
  UPDATE players SET is_ready = COALESCE(p_ready, false)
  WHERE room_id = p_room_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  RETURN COALESCE(p_ready, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_player_character(p_room_id uuid, p_character_id text, p_actor_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_actor uuid := resolve_actor(p_room_id, p_actor_id);
BEGIN
  IF p_character_id IS NULL
     OR p_character_id NOT IN (
       'mask', 'crown', 'dagger', 'lantern', 'raven', 'key', 'coin', 'rose', 'pearl', 'compass',
       'feather', 'anchor', 'candle', 'shield', 'clover', 'star', 'moon', 'wolf', 'violet', 'ember') THEN
    RAISE EXCEPTION 'Unknown character';
  END IF;
  UPDATE players SET character_id = p_character_id WHERE room_id = p_room_id AND user_id = v_actor;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_room_settings(
  p_room_id uuid,
  p_max_players integer,
  p_impostor_count integer,
  p_games_count integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_host uuid;
  v_status text;
  v_count integer;
BEGIN
  SELECT host_id, status INTO v_host, v_status FROM rooms WHERE id = p_room_id FOR UPDATE;
  IF v_host IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Only the host can change settings';
  END IF;
  IF v_status <> 'waiting' THEN
    RAISE EXCEPTION 'Settings can only change in the lobby';
  END IF;
  SELECT COUNT(*) INTO v_count FROM players WHERE room_id = p_room_id;
  IF p_max_players < GREATEST(v_count, 3) OR p_max_players > 20 THEN
    RAISE EXCEPTION 'Invalid room capacity';
  END IF;
  IF p_impostor_count < 1 OR p_impostor_count > p_max_players - 2 THEN
    RAISE EXCEPTION 'Impostor count must leave at least two normal players';
  END IF;
  IF p_games_count < 1 OR p_games_count > 10 THEN
    RAISE EXCEPTION 'Invalid number of games';
  END IF;

  UPDATE rooms
  SET max_players = p_max_players,
      impostor_count = p_impostor_count,
      games_count = p_games_count
  WHERE id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_room_timers(
  p_room_id uuid,
  p_discussion_seconds integer,
  p_voting_seconds integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM rooms
    WHERE id = p_room_id AND host_id = v_uid AND status = 'waiting'
  ) THEN
    RAISE EXCEPTION 'Only the host can change timers in the lobby';
  END IF;
  IF p_discussion_seconds < 30 OR p_discussion_seconds > 600 THEN
    RAISE EXCEPTION 'Discussion timer must be between 30 and 600 seconds';
  END IF;
  IF p_voting_seconds < 15 OR p_voting_seconds > 180 THEN
    RAISE EXCEPTION 'Voting timer must be between 15 and 180 seconds';
  END IF;

  UPDATE rooms
  SET discussion_seconds = p_discussion_seconds,
      voting_seconds = p_voting_seconds
  WHERE id = p_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_pass_play_player(p_room_id uuid, p_display_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_host uuid;
  v_mode text;
  v_max integer;
  v_status text;
  v_count integer;
  v_seat uuid := gen_random_uuid();
  v_name text := trim(p_display_name);
BEGIN
  SELECT host_id, game_mode, max_players, status
  INTO v_host, v_mode, v_max, v_status
  FROM rooms WHERE id = p_room_id FOR UPDATE;

  IF v_host IS DISTINCT FROM v_uid OR v_mode <> 'pass_play' THEN
    RAISE EXCEPTION 'Only the Pass & Play host can add players';
  END IF;
  IF v_status <> 'waiting' THEN
    RAISE EXCEPTION 'Players can only be added in the lobby';
  END IF;
  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'Name is too short';
  END IF;
  IF EXISTS (
    SELECT 1 FROM players
    WHERE room_id = p_room_id AND lower(display_name) = lower(v_name)
  ) THEN
    RAISE EXCEPTION 'That name is already at the table';
  END IF;

  SELECT COUNT(*) INTO v_count FROM players WHERE room_id = p_room_id;
  IF v_count >= v_max THEN
    RAISE EXCEPTION 'Room is full';
  END IF;

  INSERT INTO players(room_id, user_id, display_name, is_ready, character_id)
  VALUES (p_room_id, v_seat, v_name, true, 'mask');

  RETURN v_seat;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_pass_play_player(p_room_id uuid, p_player_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM rooms
    WHERE id = p_room_id AND host_id = v_uid AND game_mode = 'pass_play' AND status = 'waiting'
  ) THEN
    RAISE EXCEPTION 'Only the Pass & Play host can remove players';
  END IF;
  IF p_player_id = v_uid THEN
    RAISE EXCEPTION 'The host seat cannot be removed';
  END IF;

  DELETE FROM players WHERE room_id = p_room_id AND user_id = p_player_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rename_pass_play_player(
  p_room_id uuid,
  p_player_id uuid,
  p_display_name text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := trim(p_display_name);
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM rooms
    WHERE id = p_room_id AND host_id = v_uid AND game_mode = 'pass_play' AND status = 'waiting'
  ) THEN
    RAISE EXCEPTION 'Only the Pass & Play host can rename players';
  END IF;
  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'Name is too short';
  END IF;
  IF EXISTS (
    SELECT 1 FROM players
    WHERE room_id = p_room_id
      AND user_id <> p_player_id
      AND lower(display_name) = lower(v_name)
  ) THEN
    RAISE EXCEPTION 'That name is already at the table';
  END IF;

  UPDATE players
  SET display_name = v_name
  WHERE room_id = p_room_id AND user_id = p_player_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reorder_pass_play_players(
  p_room_id uuid,
  p_player_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_i integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM rooms
    WHERE id = p_room_id AND host_id = v_uid AND game_mode = 'pass_play' AND status = 'waiting'
  ) THEN
    RAISE EXCEPTION 'Only the Pass & Play host can reorder players';
  END IF;

  FOR v_i IN 1..COALESCE(array_length(p_player_ids, 1), 0) LOOP
    UPDATE players
    SET joined_at = now() + make_interval(secs => v_i)
    WHERE room_id = p_room_id AND user_id = p_player_ids[v_i];
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.send_reaction(p_room_id uuid, p_emoji text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_recent integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = v_uid
  ) AND NOT EXISTS (
    SELECT 1 FROM rooms WHERE id = p_room_id AND host_id = v_uid
  ) THEN
    RAISE EXCEPTION 'You are not a member of this room';
  END IF;
  IF p_emoji NOT IN ('😂', '👀', '🤨', '😱', '👍', '🤔') THEN
    RAISE EXCEPTION 'Unsupported reaction';
  END IF;

  SELECT COUNT(*) INTO v_recent
  FROM game_reactions
  WHERE room_id = p_room_id
    AND user_id = v_uid
    AND created_at > now() - interval '2 seconds';

  IF v_recent > 0 THEN
    RAISE EXCEPTION 'Please wait before sending another reaction';
  END IF;

  INSERT INTO game_reactions(room_id, user_id, emoji)
  VALUES (p_room_id, v_uid, p_emoji);

  DELETE FROM game_reactions
  WHERE room_id = p_room_id AND created_at < now() - interval '30 seconds';
END;
$$;

CREATE OR REPLACE FUNCTION public.can_join_voice(p_room_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_mode text;
BEGIN
  SELECT game_mode INTO v_mode FROM rooms WHERE id = p_room_id;
  IF v_mode IS DISTINCT FROM 'online' THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM players WHERE room_id = p_room_id AND user_id = v_uid
  ) OR EXISTS (
    SELECT 1 FROM rooms WHERE id = p_room_id AND host_id = v_uid
  );
END;
$$;

-- Cleanup (server only). SUPABASE_SETUP.md shows how to schedule it.

CREATE OR REPLACE FUNCTION public.cleanup_stale_rooms(p_max_age interval DEFAULT interval '24 hours')
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_deleted integer;
BEGIN
  DELETE FROM rooms r
  WHERE r.created_at < now() - p_max_age
    AND NOT EXISTS (SELECT 1 FROM game_live_state l WHERE l.room_id = r.id AND l.updated_at > now() - p_max_age)
    AND NOT EXISTS (SELECT 1 FROM players p WHERE p.room_id = r.id AND p.joined_at > now() - p_max_age);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
