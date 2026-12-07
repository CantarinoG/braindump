-- Items no longer have a type (task / idea / other): everything is an item, grouped by project.
-- The column stays (nullable) so older app versions keep working; nothing writes it anymore.
alter table items alter column category drop not null;
drop index if exists items_user_idx;
create index items_user_idx on items (user_id, status);
