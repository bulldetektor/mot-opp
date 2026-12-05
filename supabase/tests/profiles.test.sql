-- Profiles: created on e-mail confirmation, kept in sync, own-row RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

select has_table('public', 'profiles', 'profiles table exists');

-- Users are inserted as postgres (as GoTrue would): two confirmed, one unconfirmed.
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.no', now(), 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.no', now(), 'authenticated', 'authenticated'),
  ('cccccccc-0000-0000-0000-000000000003', 'c@example.no', null, 'authenticated', 'authenticated');

select results_eq(
  $$select id, email from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  $$values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'a@example.no')$$,
  'confirmed user gets a profile with same id and email'
);
select is_empty(
  $$select 1 from public.profiles where id = 'cccccccc-0000-0000-0000-000000000003'$$,
  'unconfirmed user gets no profile'
);

update auth.users set email_confirmed_at = now() where id = 'cccccccc-0000-0000-0000-000000000003';
select results_eq(
  $$select email from public.profiles where id = 'cccccccc-0000-0000-0000-000000000003'$$,
  $$values ('c@example.no')$$,
  'confirming the e-mail creates the profile'
);
select lives_ok(
  $$update auth.users set email_confirmed_at = null where id = 'cccccccc-0000-0000-0000-000000000003';
    update auth.users set email_confirmed_at = now() where id = 'cccccccc-0000-0000-0000-000000000003'$$,
  'confirming twice does not fail'
);
select results_eq(
  $$select count(*)::int from public.profiles where id = 'cccccccc-0000-0000-0000-000000000003'$$,
  $$values (1)$$,
  'confirming twice keeps exactly one profile'
);

update auth.users set email = 'a2@example.no' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select results_eq(
  $$select email from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  $$values ('a2@example.no')$$,
  'changing auth.users.email updates profiles.email'
);

-- Authenticated as A
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select results_eq(
  $$select id from public.profiles$$,
  $$values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid)$$,
  'user sees only own profile'
);
select results_eq(
  $$with u as (update public.profiles set name = 'Ny' returning id) select count(*)::int from u$$,
  $$values (1)$$,
  'user updates exactly one row (own)'
);
select results_eq(
  $$update public.profiles set company = 'Acme' returning name || '/' || company$$,
  $$values ('Ny/Acme')$$,
  'user can update name and company'
);
select throws_ok($$update public.profiles set email = 'x@y.no'$$, '42501', null, 'user cannot update email');
select throws_ok($$update public.profiles set id = gen_random_uuid()$$, '42501', null, 'user cannot update id');
select throws_ok(
  $$insert into public.profiles (id, email) values (gen_random_uuid(), 'z@example.no')$$,
  '42501', null, 'user cannot insert'
);
select throws_ok($$delete from public.profiles$$, '42501', null, 'user cannot delete');
select throws_ok(
  $$update public.profiles set name = repeat('x', 101)$$,
  '23514', null, 'name longer than 100 characters is rejected'
);
select throws_ok(
  $$update public.profiles set company = repeat('x', 101)$$,
  '23514', null, 'company longer than 100 characters is rejected'
);

reset role;
select results_eq(
  $$select name from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000002'$$,
  $$values ('')$$,
  'other user profile is unchanged'
);

-- Anonymous
set local role anon;
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon cannot select');
reset role;

-- Service role
set local role service_role;
select lives_ok(
  $$update public.profiles set email = 'b@example.no', name = 'Svc' where id = 'bbbbbbbb-0000-0000-0000-000000000002'$$,
  'service_role can update everything'
);
select is(
  (select name from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000002'),
  'Svc', 'service_role update applied'
);
reset role;

-- The migration's backfill and the triggers together: every confirmed user has a profile.
select is_empty(
  $$select 1 from auth.users u
    where u.email_confirmed_at is not null and u.email is not null
      and not exists (select 1 from public.profiles p where p.id = u.id)$$,
  'every confirmed user has a profile'
);

select col_not_null('public', 'profiles', 'email', 'email is not null');
select col_has_check('public', 'profiles', 'name', 'name has a check constraint');

select * from finish();
rollback;
