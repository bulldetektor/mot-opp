-- Routes are English (2026-12-05): reserve the English route names instead of the
-- Norwegian ones, so forum and meeting slugs never shadow a fixed route.
alter table public.forums
  drop constraint forums_slug_check,
  add constraint forums_slug_check check (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and slug not in ('admin', 'api', 'auth', 'join', 'log-in', 'log-out', 'me', 'privacy', '_app')
  );

alter table public.events
  drop constraint events_slug_check,
  add constraint events_slug_check check (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and slug not in ('admin', 'join', 'calendar')
  );
