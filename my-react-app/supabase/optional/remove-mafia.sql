-- DESTRUCTIVE: permanently deletes every Mafia room, match and result, then everything mafia-setup.sql added.
-- The other three modes, their rooms and their results are not touched. Run it while nobody plays Mafia.
BEGIN;

DROP TRIGGER IF EXISTS mafia_guard_room ON public.rooms;
DROP TRIGGER IF EXISTS mafia_guard_seat ON public.players;
DROP TRIGGER IF EXISTS mafia_guard_reaction ON public.game_reactions;

DELETE FROM public.rooms WHERE game_mode = 'mafia';

-- Dropping a table also removes its policies and takes it out of Realtime.
DROP TABLE IF EXISTS public.mafia_history, public.mafia_presence, public.mafia_votes, public.mafia_night_actions,
  public.mafia_players, public.mafia_matches, public.mafia_settings;

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT oid::regprocedure AS sig FROM pg_proc
           WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'mafia\_%' LOOP
    EXECUTE format('DROP FUNCTION %s', f.sig);
  END LOOP;
END $$;

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_game_mode_check;
ALTER TABLE public.rooms ADD CONSTRAINT rooms_game_mode_check CHECK (game_mode IN ('online', 'local', 'pass_play'));

CREATE OR REPLACE FUNCTION public.can_join_voice(p_room_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT is_room_member(p_room_id)
     AND EXISTS (SELECT 1 FROM rooms WHERE id = p_room_id AND game_mode = 'online');
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
SELECT 'Mafia is removed' AS result;
