-- Meetings: postal code, town and directions, plus the address split helper.
-- Relies on supabase/seed.sql: arrangor@e2e-admin.test (organizer in e2e-admin).
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- venue_address_parts ------------------------------------------------------------
select results_eq(
  $$select street, postal_code, city from public.venue_address_parts('Kaibakken 1, 6509 Kristiansund')$$,
  $$values ('Kaibakken 1', '6509', 'Kristiansund')$$,
  'splits street, postal code and town'
);
select results_eq(
  $$select street, postal_code, city from public.venue_address_parts('Storgata 5')$$,
  $$values ('Storgata 5', '', '')$$,
  'street only is kept as the street'
);
select results_eq(
  $$select street, postal_code, city from public.venue_address_parts('')$$,
  $$values ('', '', '')$$,
  'empty address gives empty parts'
);
select results_eq(
  $$select street, postal_code, city from public.venue_address_parts('Gate 1, 650 By')$$,
  $$values ('Gate 1, 650 By', '', '')$$,
  'a three-digit postal code is not split'
);

-- Organizer of e2e-admin --------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"0e0e0000-0000-4000-8000-000000000003","role":"authenticated"}';

select throws_ok(
  $$select * from public.venue_address_parts('Kaibakken 1, 6509 Kristiansund')$$,
  '42501', null, 'clients cannot execute venue_address_parts'
);

select lives_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at,
      venue_address, venue_postal_code, venue_city, directions)
    select id, 'loc-utkast', 'Utkast', now() + interval '7 days', now() + interval '7 days 2 hours',
      'Kaibakken 1', '6509', 'Kristiansund', 'Inngang fra baksiden.'
    from public.forums where slug = 'e2e-admin'$$,
  'organizer inserts the three new columns'
);
select lives_ok(
  $$update public.events set venue_postal_code = '0150', venue_city = 'Oslo', directions = ''
    where slug = 'loc-utkast'$$,
  'organizer updates the three new columns'
);
select throws_ok(
  $$update public.events set venue_postal_code = '12345' where slug = 'loc-utkast'$$,
  '23514', null, 'a five-digit postal code violates the check'
);
select throws_ok(
  $$update public.events set directions = repeat('x', 1001) where slug = 'loc-utkast'$$,
  '23514', null, 'directions over 1000 characters violate the check'
);
select lives_ok(
  $$update public.events set directions = repeat('x', 1000) where slug = 'loc-utkast'$$,
  'directions of exactly 1000 characters are fine'
);

-- Published meetings: changes bump the calendar sequence ------------------------------
reset role;
update public.events set status = 'published' where slug = 'loc-utkast';
set local role authenticated;
set local request.jwt.claims = '{"sub":"0e0e0000-0000-4000-8000-000000000003","role":"authenticated"}';

update public.events set venue_city = 'Molde' where slug = 'loc-utkast';
select is((select sequence from public.events where slug = 'loc-utkast'), 1,
  'changing venue_city of a published meeting bumps sequence');
update public.events set venue_postal_code = '6413' where slug = 'loc-utkast';
update public.events set directions = 'Ny inngang.' where slug = 'loc-utkast';
select is((select sequence from public.events where slug = 'loc-utkast'), 3,
  'changing postal code and directions bumps sequence too');

-- Anonymous reads ---------------------------------------------------------------------------
reset role;
set local role anon;
select lives_ok(
  $$select venue_postal_code, venue_city, directions from public.events$$,
  'anon can select the new columns'
);

select * from finish();
rollback;
