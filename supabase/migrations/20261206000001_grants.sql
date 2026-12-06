-- Newer Supabase projects don't auto-grant table privileges to the API roles.
-- Signed-in users get full access to their own rows (row level security still applies);
-- anonymous requests get nothing.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table settings, items, details, entries to authenticated;
revoke all on table settings, items, details, entries from anon;
