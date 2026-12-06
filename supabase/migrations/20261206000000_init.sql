-- braindump schema: raw captures (entries) are organized by AI into items + details.

create type item_category as enum ('task', 'idea', 'other');
create type item_status as enum ('open', 'done', 'dropped');
create type entry_status as enum ('pending', 'processing', 'done', 'needs_review', 'error');

-- Per-user settings. gemini_api_key is optional: falls back to the server's key.
create table settings (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  language text not null default 'auto',          -- 'auto' = same language as the input
  model text not null default 'gemini-flash-latest',
  gemini_api_key text,
  updated_at timestamptz not null default now()
);

-- Organized items. parent_id lets an item live under a macro item.
create table items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  parent_id uuid references items on delete cascade,
  category item_category not null,
  title text not null,
  description text,
  status item_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index items_user_idx on items (user_id, status, category);
create index items_parent_idx on items (parent_id);

-- Extra details remembered later about an item.
create table details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  item_id uuid not null references items on delete cascade,
  content text not null,
  entry_id uuid,
  created_at timestamptz not null default now()
);
create index details_item_idx on details (item_id);

-- Raw captures, exactly what the user typed or said.
create table entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  raw_text text,
  audio_path text,                      -- storage path in the "captures" bucket, deleted after processing
  status entry_status not null default 'pending',
  summary text,                         -- human-readable result, e.g. "Added detail to Groceries"
  review jsonb,                         -- { question, options: [{ label, actions: [...] }] }
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index entries_user_idx on entries (user_id, status, created_at desc);

alter table details add constraint details_entry_fk foreign key (entry_id) references entries on delete set null;

-- Keep updated_at fresh.
create function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger items_touch before update on items for each row execute function touch_updated_at();
create trigger settings_touch before update on settings for each row execute function touch_updated_at();

-- Row level security: each user only sees their own rows.
alter table settings enable row level security;
alter table items enable row level security;
alter table details enable row level security;
alter table entries enable row level security;

create policy own_settings on settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_items on items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_details on details for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_entries on entries for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Realtime so other devices update live.
alter publication supabase_realtime add table items, details, entries;

-- Private bucket for voice captures: files live under "<user_id>/...".
insert into storage.buckets (id, name, public) values ('captures', 'captures', false)
  on conflict (id) do nothing;

create policy captures_own_rw on storage.objects for all
  using (bucket_id = 'captures' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'captures' and (storage.foldername(name))[1] = auth.uid()::text);
