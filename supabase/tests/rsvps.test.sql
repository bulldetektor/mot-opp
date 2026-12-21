-- RSVPs (step 6): table, RLS, grants and the rsvp / event_rsvp_counts /
-- event_attendees_public / event_attendee_list functions.
-- Relies on supabase/seed.sql: arrangor@ksuitf.test (organizer in ksuitf) and
-- arrangor@testforum.test (organizer in testforum).
begin;
create extension if not exists pgtap with schema extensions;
select plan(57);

select has_table('public', 'rsvps', 'rsvps table exists');

-- Setup as superuser. Profiles (with empty names) come from the auth.users trigger.
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.no', now(), 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.no', now(), 'authenticated', 'authenticated'),
  ('cccccccc-0000-0000-0000-000000000003', 'medlem@example.no', now(), 'authenticated', 'authenticated');

insert into public.forum_memberships (forum_id, profile_id, role, status, source)
select id, 'cccccccc-0000-0000-0000-000000000003', 'member', 'subscribed', 'signup'
from public.forums where slug = 'ksuitf';

insert into public.events (id, forum_id, slug, title, starts_at, ends_at, status, is_historical)
select v.id::uuid, f.id, v.slug, v.slug, v.starts_at, v.ends_at, v.status, v.is_historical
from public.forums f,
  (values
    ('eeeeeeee-0000-0000-0000-000000000001', 'rsvp-upcoming', now() + interval '5 days', now() + interval '5 days 2 hours', 'published', false),
    ('eeeeeeee-0000-0000-0000-000000000002', 'rsvp-withdraw', now() + interval '6 days', now() + interval '6 days 2 hours', 'published', false),
    ('eeeeeeee-0000-0000-0000-000000000003', 'rsvp-draft', now() + interval '7 days', now() + interval '7 days 2 hours', 'draft', false),
    ('eeeeeeee-0000-0000-0000-000000000004', 'rsvp-cancelled', now() + interval '8 days', now() + interval '8 days 2 hours', 'cancelled', false),
    ('eeeeeeee-0000-0000-0000-000000000005', 'rsvp-historical', now() + interval '9 days', now() + interval '9 days 2 hours', 'published', true),
    ('eeeeeeee-0000-0000-0000-000000000006', 'rsvp-started', now() - interval '1 minute', now() + interval '2 hours', 'published', false),
    ('eeeeeeee-0000-0000-0000-000000000007', 'rsvp-ended', now() - interval '3 hours', now() - interval '1 hour', 'published', false)
  ) as v(id, slug, starts_at, ends_at, status, is_historical)
where f.slug = 'ksuitf';

-- An upcoming published meeting in an inactive forum, with a going RSVP.
insert into public.events (id, forum_id, slug, title, starts_at, ends_at, status)
select 'eeeeeeee-0000-0000-0000-000000000008', id, 'rsvp-inactive', 'rsvp-inactive',
  now() + interval '5 days', now() + interval '5 days 2 hours', 'published'
from public.forums where slug = 'arkivert';
insert into public.rsvps (event_id, profile_id, response)
values ('eeeeeeee-0000-0000-0000-000000000008', 'cccccccc-0000-0000-0000-000000000003', 'going');

-- Anonymous visitors
set local role anon;
select throws_ok($$select * from public.rsvps$$, '42501', null, 'anon cannot read rsvps');
select throws_ok(
  $$select public.rsvp('eeeeeeee-0000-0000-0000-000000000001', true, false, null)$$,
  '42501', null, 'anon cannot call rsvp'
);
select throws_ok(
  $$select * from public.event_attendees_public('eeeeeeee-0000-0000-0000-000000000001')$$,
  '42501', null, 'anon cannot call event_attendees_public'
);
select throws_ok(
  $$select * from public.event_attendee_list('eeeeeeee-0000-0000-0000-000000000001')$$,
  '42501', null, 'anon cannot call event_attendee_list'
);
select lives_ok(
  $$select * from public.event_rsvp_counts(array['eeeeeeee-0000-0000-0000-000000000001']::uuid[])$$,
  'anon can call event_rsvp_counts'
);

-- Authenticated as A (profile name still empty)
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000001', true, false, null), 'name_required',
  'going without a stored name and no name given is name_required'
);
select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000001', true, false, '   '), 'name_required',
  'a blank name is name_required'
);
select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000001', true, false, repeat('x', 101)), 'invalid_name',
  'a name over 100 characters is invalid_name'
);
select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000001', true, false, '  Kari  '), 'ok',
  'going with a name is ok'
);
select is(
  (select name from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'Kari',
  'the trimmed name is saved to the profile'
);
select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000001', true, true, 'Annet'), 'ok',
  'going again is ok'
);
select results_eq(
  $$select count(*)::int, bool_and(is_anonymous)
    from public.rsvps where event_id = 'eeeeeeee-0000-0000-0000-000000000001'$$,
  $$values (1, true)$$,
  'going again updates the one row and its anonymity'
);
select is(
  (select name from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'Kari',
  'an existing profile name is never overwritten'
);

-- not_found
select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000003', true, false, null), 'not_found',
  'a draft is not_found'
);
select is(
  public.rsvp('99999999-9999-4999-8999-999999999999', true, false, null), 'not_found',
  'an unknown event is not_found'
);
select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000003', false, false, null), 'not_found',
  'withdrawing from a draft is not_found'
);

-- closed: cancelled, historical and started events, going and withdrawing
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000004', true, false, null), 'closed', 'going to a cancelled event is closed');
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000004', false, false, null), 'closed', 'withdrawing from a cancelled event is closed');
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000005', true, false, null), 'closed', 'going to a historical event is closed');
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000005', false, false, null), 'closed', 'withdrawing from a historical event is closed');
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000006', true, false, null), 'closed', 'going to a started event is closed');
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000006', false, false, null), 'closed', 'withdrawing from a started event is closed');

-- Inactive forum
select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000008', true, false, null), 'not_found',
  'a meeting in an inactive forum is not_found'
);
select is(
  (select count(*)::int from public.event_attendees_public('eeeeeeee-0000-0000-0000-000000000008')), 0,
  'no public list for a meeting in an inactive forum'
);

-- Withdrawing
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000002', true, false, null), 'ok', 'A goes to the withdraw event');
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000002', false, false, null), 'ok', 'withdrawing is ok');
select results_eq(
  $$select response from public.rsvps where event_id = 'eeeeeeee-0000-0000-0000-000000000002'$$,
  $$values ('not_going')$$,
  'withdrawing keeps the row as not_going'
);
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000002', false, false, null), 'ok', 'withdrawing again is ok');

-- responded_at: switching anonymity keeps the sign-up time, re-signing up resets it
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000002', true, false, null), 'ok', 'A signs up again');
reset role;
update public.rsvps set responded_at = now() - interval '1 day'
where event_id = 'eeeeeeee-0000-0000-0000-000000000002' and profile_id = 'aaaaaaaa-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000002', true, true, null), 'ok', 'A switches anonymity');
select ok(
  (select responded_at < now() - interval '23 hours' from public.rsvps
   where event_id = 'eeeeeeee-0000-0000-0000-000000000002'),
  'switching anonymity keeps responded_at'
);
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000002', false, false, null), 'ok', 'A withdraws');
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000002', true, false, null), 'ok', 'A signs up after withdrawing');
select ok(
  (select responded_at > now() - interval '1 minute' from public.rsvps
   where event_id = 'eeeeeeee-0000-0000-0000-000000000002'),
  'signing up after withdrawing resets responded_at'
);
select is(public.rsvp('eeeeeeee-0000-0000-0000-000000000002', false, false, null), 'ok', 'A withdraws again');

-- Direct writes are not granted to authenticated
select throws_ok(
  $$insert into public.rsvps (event_id, profile_id, response)
    values ('eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'going')$$,
  '42501', null, 'authenticated cannot insert into rsvps'
);
select throws_ok(
  $$update public.rsvps set is_anonymous = true$$,
  '42501', null, 'authenticated cannot update rsvps'
);
select throws_ok(
  $$delete from public.rsvps$$,
  '42501', null, 'authenticated cannot delete from rsvps'
);

-- Authenticated as B
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';

select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000002', false, false, null), 'ok',
  'withdrawing without a row is ok'
);
select is(
  (select count(*)::int from public.rsvps), 0,
  'withdrawing without a row creates no row'
);
select is(
  public.rsvp('eeeeeeee-0000-0000-0000-000000000001', true, false, 'Bea'), 'ok',
  'B goes to the upcoming event'
);

-- Row level security
select results_eq(
  $$select profile_id::text from public.rsvps$$,
  $$values ('bbbbbbbb-0000-0000-0000-000000000002')$$,
  'B sees only their own rows'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select results_eq(
  $$select event_id::text, response from public.rsvps order by event_id$$,
  $$values ('eeeeeeee-0000-0000-0000-000000000001', 'going'), ('eeeeeeee-0000-0000-0000-000000000002', 'not_going')$$,
  'A sees only their own rows'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"0e0e0000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(
  (select count(*)::int from public.rsvps
   where event_id in ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002')),
  3,
  'the forum organizer sees all rows for their forum'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"0e0e0000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  (select count(*)::int from public.rsvps
   where event_id in ('eeeeeeee-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002')),
  0,
  'an organizer of another forum sees none'
);

-- Counts: not_going, draft and (as cancelled) published rules
reset role;
insert into public.rsvps (event_id, profile_id, response) values
  ('eeeeeeee-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'going'),
  ('eeeeeeee-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'going'),
  ('eeeeeeee-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'not_going');

set local role anon;
select results_eq(
  $$select event_id::text, going from public.event_rsvp_counts(array[
      'eeeeeeee-0000-0000-0000-000000000001',
      'eeeeeeee-0000-0000-0000-000000000003',
      'eeeeeeee-0000-0000-0000-000000000004']::uuid[])
    order by event_id$$,
  $$values ('eeeeeeee-0000-0000-0000-000000000001', 2), ('eeeeeeee-0000-0000-0000-000000000004', 1)$$,
  'counts only going, include cancelled events, omit drafts'
);
select is(
  (select count(*)::int from public.event_rsvp_counts(array['eeeeeeee-0000-0000-0000-000000000003']::uuid[])),
  0,
  'a draft event has no count even with a going row'
);

select is(
  (select count(*)::int from public.event_rsvp_counts(array['eeeeeeee-0000-0000-0000-000000000008']::uuid[])), 0,
  'a meeting in an inactive forum has no count'
);

-- Public attendee list
reset role;
update public.rsvps set responded_at = now() - interval '1 hour'
where event_id = 'eeeeeeee-0000-0000-0000-000000000001'
  and profile_id = 'aaaaaaaa-0000-0000-0000-000000000001';

set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
select results_eq(
  $$select name, is_self, is_anonymous
    from public.event_attendees_public('eeeeeeee-0000-0000-0000-000000000001')$$,
  $$values (null::text, false, true), ('Bea', true, false)$$,
  'an anonymous attendee has no name for others; list is ordered by response time'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select results_eq(
  $$select name, is_self from public.event_attendees_public('eeeeeeee-0000-0000-0000-000000000001')
    where is_self$$,
  $$values ('Kari', true)$$,
  'an anonymous attendee sees their own name'
);

reset role;
insert into public.rsvps (event_id, profile_id, response) values
  ('eeeeeeee-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000001', 'going'),
  ('eeeeeeee-0000-0000-0000-000000000007', 'aaaaaaaa-0000-0000-0000-000000000001', 'going');
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is(
  (select count(*)::int from public.event_attendees_public('eeeeeeee-0000-0000-0000-000000000007')), 0,
  'no public list for an ended event'
);
select is(
  (select count(*)::int from public.event_attendees_public('eeeeeeee-0000-0000-0000-000000000005')), 0,
  'no public list for a historical event'
);
select is(
  (select count(*)::int from public.event_attendees_public('eeeeeeee-0000-0000-0000-000000000004')), 0,
  'no public list for a cancelled event'
);

-- Organizer attendee list
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is(
  (select count(*)::int from public.event_attendee_list('eeeeeeee-0000-0000-0000-000000000001')), 0,
  'a plain member gets an empty attendee list'
);

reset role;
insert into public.rsvps (event_id, profile_id, response, responded_at)
values ('eeeeeeee-0000-0000-0000-000000000001', null, 'going', now() + interval '1 minute');

set local role authenticated;
set local request.jwt.claims = '{"sub":"0e0e0000-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$select name, email, is_anonymous
    from public.event_attendee_list('eeeeeeee-0000-0000-0000-000000000001')$$,
  $$values ('Kari', 'a@example.no', true), ('Bea', 'b@example.no', false),
    ('Slettet bruker', null::text, false)$$,
  'the organizer sees name and e-mail; a deleted user is Slettet bruker'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"0e0e0000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  (select count(*)::int from public.event_attendee_list('eeeeeeee-0000-0000-0000-000000000001')), 0,
  'an organizer of another forum gets an empty attendee list'
);

select * from finish();
rollback;
