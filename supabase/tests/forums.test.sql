-- Forums: table shape, public visibility (RLS + column grants) and constraints.
-- Relies on data from migrations (ksuitf) and supabase/seed.sql (testforum, arkivert, e2e-admin).
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- Shape and production data
select has_table('public', 'forums', 'forums table exists');
select col_is_unique('public', 'forums', 'slug', 'slug is unique');
select results_eq(
  $$select name from public.forums where slug = 'ksuitf'$$,
  array['KSU IT-Forum'],
  'KSU IT-Forum is created by a migration'
);

-- Anonymous visitors: only active forums, only public columns, read-only
set local role anon;

select results_eq(
  $$select slug from public.forums order by slug$$,
  array['e2e-admin', 'ksuitf', 'testforum'],
  'anon sees active forums only'
);
select throws_ok(
  $$select reply_to from public.forums$$,
  '42501', null, 'anon cannot read reply_to'
);
select throws_ok(
  $$select sender_name from public.forums$$,
  '42501', null, 'anon cannot read sender_name'
);
select throws_ok(
  $$insert into public.forums (slug, name, sender_name) values ('x', 'x', 'x')$$,
  '42501', null, 'anon cannot insert'
);
select throws_ok(
  $$update public.forums set name = 'x'$$,
  '42501', null, 'anon cannot update'
);
select throws_ok(
  $$delete from public.forums$$,
  '42501', null, 'anon cannot delete'
);

reset role;

-- Slug format and reserved route names
select throws_ok(
  format($$insert into public.forums (slug, name, sender_name) values (%L, 'x', 'x')$$, s),
  '23514', null, format('slug %L is rejected', s)
)
from unnest(array[
  'Admin', 'admin', 'api', 'auth', 'join', 'log-in', 'log-out', 'me', 'privacy', '_app',
  'bad slug', '-start', 'slutt-', 'a--b'
]) as s;

-- Routes are English: the old Norwegian route names are ordinary slugs now
select lives_ok(
  format($$insert into public.forums (slug, name, sender_name) values (%L, 'x', 'x')$$, s),
  format('slug %L is allowed', s)
)
from unnest(array['bli-med', 'logg-inn', 'logg-ut', 'meg', 'personvern']) as s;

-- Accent colour and theme
select throws_ok(
  $$insert into public.forums (slug, name, sender_name, accent_color) values ('farge-1', 'x', 'x', 'blue')$$,
  '23514', null, 'accent colour must be hex'
);
select throws_ok(
  $$insert into public.forums (slug, name, sender_name, accent_color) values ('farge-2', 'x', 'x', '#12345')$$,
  '23514', null, 'accent colour must have six hex digits'
);
select throws_ok(
  $$insert into public.forums (slug, name, sender_name, theme) values ('tema-1', 'x', 'x', 'dark')$$,
  '23514', null, 'theme must be a known theme'
);

-- Valid values
select lives_ok(
  $$insert into public.forums (slug, name, sender_name) values ('ocean-network', 'Ocean Network', 'Ocean Network')$$,
  'hyphenated slug is accepted'
);
select lives_ok(
  $$insert into public.forums (slug, name, sender_name, accent_color) values ('farge-3', 'x', 'x', '#0B5FA5')$$,
  'hex accent colour is accepted'
);
select lives_ok(
  $$insert into public.forums (slug, name, sender_name, accent_color) values ('farge-4', 'x', 'x', null)$$,
  'accent colour may be null'
);

select * from finish();
rollback;
