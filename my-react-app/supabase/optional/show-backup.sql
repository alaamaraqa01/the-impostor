-- READ-ONLY. The original functions, policies, constraints and triggers that file 01 saved.
-- To restore one, run its definition. If the setup ran more than once, use the earliest saved_at.
SELECT saved_at, kind, name, definition FROM impostor_backup.definitions ORDER BY saved_at, kind, name;
