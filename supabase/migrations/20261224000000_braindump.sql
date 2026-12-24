-- braindump shares one Supabase project (and one login) with the other Habitlock apps.
-- Everything it owns lives in its own "braindump" schema, so table names can't clash.

create schema braindump;

-- Organized items. A top-level item is a project (or a loose thing); parent_id nests steps under it.
create table braindump.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  parent_id uuid,
  title text not null,
  description text,
  status text not null default 'open' check (status in ('open', 'done', 'dropped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (id, user_id),
  -- An item can only sit under an item of the same person.
  foreign key (parent_id, user_id) references braindump.items (id, user_id) on delete cascade
);
create index items_user_idx on braindump.items (user_id, status);
create index items_parent_idx on braindump.items (parent_id, user_id);

-- Raw dumps, exactly what the person typed or said.
create table braindump.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  raw_text text,
  audio_path text,          -- path in the "braindump-captures" bucket; the file is deleted once organized
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'needs_review', 'error')),
  summary text,             -- what was done with it, e.g. "Added 'buy chips' to Groceries"
  review jsonb,             -- { question, options: [{ label, actions: [...] }] }
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index entries_user_idx on braindump.entries (user_id, status, created_at desc);

-- One row per person. Everyone brings their own Gemini key.
create table braindump.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  language text not null default 'auto',   -- 'auto' = same language as the dump
  model text not null default 'gemini-flash-latest',
  gemini_api_key text,
  updated_at timestamptz not null default now()
);

create function braindump.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger items_touch before update on braindump.items for each row execute function braindump.touch_updated_at();
create trigger settings_touch before update on braindump.settings for each row execute function braindump.touch_updated_at();

-- Each person only sees and changes their own rows; without signing in there is no access at all.
alter table braindump.items enable row level security;
alter table braindump.entries enable row level security;
alter table braindump.settings enable row level security;
create policy own_items on braindump.items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_entries on braindump.entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_settings on braindump.settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant usage on schema braindump to authenticated;
grant select, insert, update, delete on braindump.items, braindump.entries, braindump.settings to authenticated;

-- Other devices update live.
alter publication supabase_realtime add table braindump.items, braindump.entries;

-- Private bucket for recordings waiting to be organized: files live under "<user_id>/...".
insert into storage.buckets (id, name, public) values ('braindump-captures', 'braindump-captures', false);
create policy braindump_captures_own on storage.objects for all to authenticated
  using (bucket_id = 'braindump-captures' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'braindump-captures' and (storage.foldername(name))[1] = (select auth.uid())::text);
