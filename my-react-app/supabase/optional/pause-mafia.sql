-- Stops NEW Mafia rooms and deletes nothing. Running matches can finish. Undo: run supabase/mafia-setup.sql again.
REVOKE EXECUTE ON FUNCTION public.mafia_create_room(text, jsonb) FROM authenticated;
NOTIFY pgrst, 'reload schema';
SELECT 'Mafia is paused' AS result;
