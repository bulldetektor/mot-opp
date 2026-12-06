-- Forum memberships: follow/unfollow functions, RLS, grants, name from sign-up.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

select has_table('public', 'forum_memberships', 'forum_memberships table exists');

insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.no', now(), 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.no', now(), 'authenticated', 'authenticated');

-- Authenticated as A
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is(public.follow_forum('ksuitf', 'qr'), true, 'follow_forum returns true for an active forum');
select results_eq(
  $$select status, role, source, consent_at is not null, status_reason is null
    from public.forum_memberships m join public.forums f on f.id = m.forum_id
    where f.slug = 'ksuitf'$$,
  $$values ('subscribed', 'member', 'qr', true, true)$$,
  'first follow creates a subscribed member row with consent'
);

-- now() is constant in the test transaction: age the consent so a change would show.
reset role;
update public.forum_memberships set consent_at = now() - interval '2 days';
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is(public.follow_forum('ksuitf', 'signup'), true, 'following again returns true');
select results_eq(
  $$select source, consent_at = now() - interval '2 days' from public.forum_memberships$$,
  $$values ('qr', true)$$,
  'following again keeps source and consent_at'
);

select is(public.unfollow_forum('ksuitf'), true, 'unfollow_forum returns true');
select results_eq(
  $$select status, status_reason from public.forum_memberships$$,
  $$values ('unsubscribed', 'user')$$,
  'unfollow sets unsubscribed with reason user'
);
select lives_ok($$select public.unfollow_forum('ksuitf')$$, 'unfollowing twice does not fail');
select results_eq(
  $$select status, status_reason from public.forum_memberships$$,
  $$values ('unsubscribed', 'user')$$,
  'unfollowing twice leaves the row unchanged'
);

-- Age the consent again so a new one is visible.
reset role;
update public.forum_memberships set consent_at = now() - interval '1 day';
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is(public.follow_forum('ksuitf', 'signup'), true, 'follow again after unfollow returns true');
select results_eq(
  $$select status, status_reason is null, source, consent_at = now() from public.forum_memberships$$,
  $$values ('subscribed', true, 'signup', true)$$,
  'following again after unfollow resubscribes with new consent and source'
);

select is(public.follow_forum('arkivert', 'signup'), false, 'inactive forum returns false');
select is(public.follow_forum('nope', 'signup'), false, 'unknown forum returns false');
select is(
  (select count(*)::int from public.forum_memberships), 1,
  'no rows created for inactive or unknown forums'
);
select is(public.unfollow_forum('arkivert'), false, 'unfollow inactive forum returns false');
select is(public.unfollow_forum('nope'), false, 'unfollow unknown forum returns false');

select throws_ok(
  $$select public.follow_forum('testforum', 'Bad Source!')$$,
  '23514', null, 'invalid source is rejected by the check constraint'
);
select is(
  (select count(*)::int from public.forum_memberships), 1,
  'no row created for invalid source'
);

-- Direct writes are not allowed
select throws_ok(
  $$insert into public.forum_memberships (forum_id, profile_id, source)
    select id, 'aaaaaaaa-0000-0000-0000-000000000001', 'qr' from public.forums where slug = 'testforum'$$,
  '42501', null, 'authenticated cannot insert directly'
);
select throws_ok($$update public.forum_memberships set role = 'owner'$$, '42501', null, 'authenticated cannot update directly');
select throws_ok($$delete from public.forum_memberships$$, '42501', null, 'authenticated cannot delete directly');

-- Authenticated as B
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select is_empty($$select 1 from public.forum_memberships$$, 'user B sees none of A''s rows');
select is(public.follow_forum('ksuitf', 'qr'), true, 'user B can follow');
select is((select count(*)::int from public.forum_memberships), 1, 'user B sees only own row');

-- Anonymous
reset role;
set local role anon;
select throws_ok($$select * from public.forum_memberships$$, '42501', null, 'anon cannot select');
select throws_ok($$select public.follow_forum('ksuitf', 'qr')$$, '42501', null, 'anon cannot execute follow_forum');
select throws_ok($$select public.unfollow_forum('ksuitf')$$, '42501', null, 'anon cannot execute unfollow_forum');
reset role;

-- Organizer role survives following again
insert into public.forum_memberships (forum_id, profile_id, role, status, source)
  select id, 'aaaaaaaa-0000-0000-0000-000000000001', 'organizer', 'unsubscribed', 'qr'
  from public.forums where slug = 'testforum';
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is(public.follow_forum('testforum', 'signup'), true, 'organizer can follow again');
select results_eq(
  $$select role, status from public.forum_memberships m join public.forums f on f.id = m.forum_id where f.slug = 'testforum'$$,
  $$values ('organizer', 'subscribed')$$,
  'organizer role is kept when following again'
);
reset role;

-- No session: functions return false
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated"}';
select is(public.follow_forum('ksuitf', 'qr'), false, 'follow without a user returns false');
select is(public.unfollow_forum('ksuitf'), false, 'unfollow without a user returns false');
reset role;

-- Cascade
delete from auth.users where id = 'bbbbbbbb-0000-0000-0000-000000000002';
select is_empty(
  $$select 1 from public.forum_memberships where profile_id = 'bbbbbbbb-0000-0000-0000-000000000002'$$,
  'deleting a user removes memberships'
);

-- Name from sign-up
insert into auth.users (id, email, email_confirmed_at, aud, role, raw_user_meta_data) values
  ('dddddddd-0000-0000-0000-000000000004', 'd@example.no', now(), 'authenticated', 'authenticated', '{"name":"  Kari Nordmann  "}'),
  ('eeeeeeee-0000-0000-0000-000000000005', 'e@example.no', now(), 'authenticated', 'authenticated', jsonb_build_object('name', repeat('x', 150))),
  ('ffffffff-0000-0000-0000-000000000006', 'f@example.no', now(), 'authenticated', 'authenticated', '{}'),
  ('99999999-0000-0000-0000-000000000009', 'g@example.no', now(), 'authenticated', 'authenticated', jsonb_build_object('name', repeat('x', 99) || ' tail'));
select is((select name from public.profiles where id = 'dddddddd-0000-0000-0000-000000000004'), 'Kari Nordmann', 'name is trimmed from sign-up metadata');
select is((select char_length(name) from public.profiles where id = 'eeeeeeee-0000-0000-0000-000000000005'), 100, 'long name is cut to 100');
select is((select name from public.profiles where id = 'ffffffff-0000-0000-0000-000000000006'), '', 'missing name gives empty string');
select is((select name from public.profiles where id = '99999999-0000-0000-0000-000000000009'), repeat('x', 99), 'a cut that ends in a space is trimmed again');

select col_has_check('public', 'forum_memberships', 'source', 'source has a check constraint');
select has_function('public', 'follow_forum', array['text', 'text'], 'follow_forum exists');
select has_function('public', 'unfollow_forum', array['text'], 'unfollow_forum exists');

select * from finish();
rollback;
