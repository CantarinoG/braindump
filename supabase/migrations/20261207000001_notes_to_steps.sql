-- No more notes: every detail becomes a sub-item (step) of the item it was attached to.
-- The details table stays (empty) so older app versions still load; nothing writes it anymore.
insert into items (user_id, parent_id, title, created_at, updated_at)
select user_id, item_id, content, created_at, created_at
from details
order by created_at;

delete from details;
