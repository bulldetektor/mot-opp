-- Events: meetings arranged by a forum (spec §4).
create table public.events (
  id uuid primary key default gen_random_uuid(),
  forum_id uuid not null references public.forums (id) on delete cascade,
  -- URL segment: /<forum>/<slug>. Must not shadow fixed routes under a forum.
  slug text not null
    check (
      slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      and slug not in ('admin', 'bli-med', 'calendar')
    ),
  title text not null check (btrim(title) <> ''),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  venue_name text not null default '',
  venue_address text not null default '',
  map_url text check (map_url ~ '^https?://'),
  -- Tiptap JSON; rendered through a whitelist, never as stored HTML.
  description_json jsonb not null default '{"type":"doc","content":[]}',
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled')),
  is_historical boolean not null default false,
  manual_attendee_count int check (manual_attendee_count >= 0),
  invitation_sent_at timestamptz,
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (forum_id, slug),
  check (ends_at > starts_at)
);

create index events_forum_starts_at_idx on public.events (forum_id, starts_at);

alter table public.events enable row level security;

create policy "Published meetings of active forums are public"
  on public.events
  for select
  to anon, authenticated
  using (
    status in ('published', 'cancelled')
    and exists (select 1 from public.forums f where f.id = forum_id and f.is_active)
  );

-- Explicit grants; internal send timestamps are not public.
revoke all on public.events from anon, authenticated;
grant select (
  id, forum_id, slug, title, starts_at, ends_at, venue_name, venue_address, map_url,
  description_json, status, is_historical, manual_attendee_count, created_at
) on public.events to anon, authenticated;
grant select, insert, update, delete on public.events to service_role;
