-- READ-ONLY. Shows the live schema. Changes nothing.
-- Returns one JSON cell: click it, copy it, and keep it as a record of the state before the upgrade.
SELECT jsonb_pretty(jsonb_build_object(
  'columns', (SELECT jsonb_agg(table_name || '.' || column_name || ' ' || udt_name ||
                CASE WHEN is_nullable = 'NO' THEN ' not null' ELSE '' END ORDER BY table_name, ordinal_position)
              FROM information_schema.columns WHERE table_schema = 'public'),
  'constraints', (SELECT jsonb_agg(conrelid::regclass || ': ' || conname || ' ' || pg_get_constraintdef(oid) ORDER BY conrelid::regclass::text, conname)
              FROM pg_constraint WHERE connamespace = 'public'::regnamespace),
  'indexes', (SELECT jsonb_agg(indexdef ORDER BY tablename, indexname) FROM pg_indexes WHERE schemaname = 'public'),
  'rls', (SELECT jsonb_agg(relname || ' rls=' || relrowsecurity ORDER BY relname)
              FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'),
  'policies', (SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename, policyname) FROM pg_policies p WHERE schemaname = 'public'),
  'triggers', (SELECT jsonb_agg(pg_get_triggerdef(t.oid)) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
              WHERE c.relnamespace = 'public'::regnamespace AND NOT t.tgisinternal),
  'realtime_tables', (SELECT jsonb_agg(tablename ORDER BY tablename) FROM pg_publication_tables WHERE pubname = 'supabase_realtime'),
  'functions', (SELECT jsonb_agg(pg_get_functiondef(p.oid) ORDER BY p.proname) FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
                AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e'))
)) AS schema_report;
