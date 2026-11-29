-- Forums: one row per professional forum hosted on MøtOpp (spec §4).
create table public.forums (
  id uuid primary key default gen_random_uuid(),
  -- URL segment: /<slug>. Lowercase words joined by single hyphens; must not
  -- shadow fixed app routes.
  slug text not null unique
    check (
      slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      and slug not in ('admin', 'api', 'auth', 'bli-med', 'logg-inn', 'logg-ut', 'meg', 'personvern', '_app')
    ),
  name text not null,
  description text not null default '',
  logo_path text,
  theme text not null default 'kystlys' check (theme in ('kystlys', 'terminal')),
  accent_color text check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  sender_name text not null,
  -- Organizer contact address; nullable until forum settings exist.
  reply_to text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.forums enable row level security;

create policy "Active forums are public"
  on public.forums
  for select
  to anon, authenticated
  using (is_active);

-- Explicit grants (no default Data API grants). Revoke first so the result does
-- not depend on project settings. Organizer contact columns are not public.
revoke all on public.forums from anon, authenticated;
grant select (id, slug, name, description, logo_path, theme, accent_color, is_active, created_at)
  on public.forums to anon, authenticated;
grant select, insert, update, delete on public.forums to service_role;
