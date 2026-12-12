-- Events, admin side (step 5): organizer RLS, column grants, the events_admin_rules
-- trigger, the cover check and the event-covers bucket.
-- Relies on supabase/seed.sql: arrangor@ksuitf.test (organizer in ksuitf),
-- arrangor@testforum.test (organizer in testforum) and arrangor@e2e-admin.test
-- (organizer in e2e-admin).
begin;
create extension if not exists pgtap with schema extensions;
select plan(72);

-- Rows changed by one statement (a data-modifying CTE cannot run inside results_eq).
create function pg_temp.affected(p_sql text) returns int
language plpgsql as $fn$
declare
  v_count int;
begin
  execute p_sql;
  get diagnostics v_count = row_count;
  return v_count;
end;
$fn$;

select has_function('public', 'is_forum_organizer', array['uuid'], 'is_forum_organizer exists');
select has_function('public', 'cover_forum_id', array['text'], 'cover_forum_id exists');

-- Setup as superuser: a fresh member of ksuitf, a draft and a cover object in testforum.
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('cccccccc-0000-0000-0000-000000000003', 'medlem@example.no', now(), 'authenticated', 'authenticated');
insert into public.forum_memberships (forum_id, profile_id, role, status, source)
select id, 'cccccccc-0000-0000-0000-000000000003', 'member', 'subscribed', 'signup'
from public.forums where slug = 'ksuitf';

insert into public.events (forum_id, slug, title, starts_at, ends_at)
select id, 'test-utkast', 'Testforumets utkast', now() + interval '3 days', now() + interval '3 days 2 hours'
from public.forums where slug = 'testforum';

insert into storage.objects (bucket_id, name)
select 'event-covers', id || '/x/t.webp' from public.forums where slug = 'testforum';

select results_eq(
  $$select f.slug, m.role, m.status, m.source
    from public.forum_memberships m
    join public.forums f on f.id = m.forum_id
    join auth.users u on u.id = m.profile_id
    where u.email like 'arrangor@%' order by 1$$,
  $$values ('e2e-admin', 'organizer', 'subscribed', 'signup'),
           ('ksuitf', 'organizer', 'subscribed', 'signup'),
           ('testforum', 'organizer', 'subscribed', 'signup')$$,
  'seed has one organizer per forum'
);
select results_eq(
  $$select p.name from public.profiles p
    join auth.users u on u.id = p.id where u.email like 'arrangor@%' order by u.email$$,
  array['Arrangør E2E', 'Arrangør KSU', 'Arrangør Test'],
  'seed organizers get profiles with names'
);
select is(
  (select count(*)::int from auth.identities i join auth.users u on u.id = i.user_id
   where u.email like 'arrangor@%' and i.provider = 'email'),
  3,
  'seed organizers have e-mail identities'
);

select results_eq(
  $$select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'event-covers'$$,
  $$values (true, 5242880::bigint, '{image/jpeg,image/png,image/webp}'::text[])$$,
  'event-covers bucket is public, 5 MB, JPEG/PNG/WebP'
);

-- Organizer of ksuitf ---------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"0e0e0000-0000-4000-8000-000000000001","role":"authenticated"}';

select is(public.is_forum_organizer((select id from public.forums where slug = 'ksuitf')), true,
  'organizer is organizer of ksuitf');
select is(public.is_forum_organizer((select id from public.forums where slug = 'testforum')), false,
  'organizer of ksuitf is not organizer of testforum');
select is(public.is_forum_organizer(null), false, 'null forum is never organized');

select lives_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    select id, 'admin-utkast', 'Utkast', now() + interval '7 days', now() + interval '7 days 2 hours'
    from public.forums where slug = 'ksuitf'$$,
  'organizer inserts a draft into own forum'
);
select results_eq(
  $$select status, published_at is null, sequence, updated_at = now() from public.events where slug = 'admin-utkast'$$,
  $$values ('draft', true, 0, true)$$,
  'organizer reads back own draft: not published, sequence 0'
);
select is(
  (select count(*)::int from public.events e join public.forums f on f.id = e.forum_id
   where f.slug = 'ksuitf' and e.slug = 'utkast'),
  1,
  'organizer sees seeded drafts of own forum'
);
select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at, published_at)
    select id, 'admin-x', 'x', now(), now() + interval '1 hour', now() from public.forums where slug = 'ksuitf'$$,
  '42501', null, 'organizer cannot insert published_at'
);
select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at, invitation_sent_at)
    select id, 'admin-x', 'x', now(), now() + interval '1 hour', now() from public.forums where slug = 'ksuitf'$$,
  '42501', null, 'organizer cannot insert invitation_sent_at'
);

-- Another forum
select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    select id, 'inntrenger', 'x', now(), now() + interval '1 hour' from public.forums where slug = 'testforum'$$,
  '42501', null, 'organizer cannot insert into another forum'
);
select is(
  pg_temp.affected($$update public.events set title = 'Kapret'
    where forum_id = (select id from public.forums where slug = 'testforum')$$),
  0, 'organizer cannot update meetings of another forum'
);
select is(
  pg_temp.affected($$delete from public.events
    where forum_id = (select id from public.forums where slug = 'testforum')$$),
  0, 'organizer cannot delete meetings of another forum'
);
select is(
  (select count(*)::int from public.events e join public.forums f on f.id = e.forum_id
   where f.slug = 'testforum' and e.status = 'draft'),
  0, 'organizer does not see drafts of another forum'
);
select throws_ok(
  $$update public.events set forum_id = (select id from public.forums where slug = 'testforum')
    where slug = 'admin-utkast'$$,
  '42501', null, 'organizer cannot move a meeting to another forum'
);

-- Columns outside the update grant
select throws_ok($$update public.events set invitation_sent_at = now() where slug = 'admin-utkast'$$,
  '42501', null, 'organizer cannot update invitation_sent_at');
select throws_ok($$update public.events set reminder_sent_at = now() where slug = 'admin-utkast'$$,
  '42501', null, 'organizer cannot update reminder_sent_at');
select throws_ok($$update public.events set published_at = now() where slug = 'admin-utkast'$$,
  '42501', null, 'organizer cannot update published_at');
select throws_ok($$update public.events set is_historical = true where slug = 'admin-utkast'$$,
  '42501', null, 'organizer cannot update is_historical');
select throws_ok($$update public.events set sequence = 9 where slug = 'admin-utkast'$$,
  '42501', null, 'organizer cannot update sequence');

-- Draft changes do not bump sequence
select lives_ok($$update public.events set title = 'Utkast 2' where slug = 'admin-utkast'$$,
  'organizer edits own draft');
select is((select sequence from public.events where slug = 'admin-utkast'), 0,
  'editing a never-published draft keeps sequence 0');

-- Publish, slug lock, unpublish
select lives_ok($$update public.events set status = 'published' where slug = 'admin-utkast'$$,
  'organizer publishes own draft');
select results_eq(
  $$select status, published_at = now(), sequence from public.events where slug = 'admin-utkast'$$,
  $$values ('published', true, 0)$$,
  'publishing sets published_at and keeps sequence 0'
);
select throws_ok($$update public.events set slug = 'nytt-navn' where slug = 'admin-utkast'$$,
  'P0001', 'slug is locked', 'slug is locked once published');
select lives_ok($$update public.events set status = 'draft' where slug = 'admin-utkast'$$,
  'organizer unpublishes a meeting without invitation');
select results_eq(
  $$select status, published_at is not null, sequence from public.events where slug = 'admin-utkast'$$,
  $$values ('draft', true, 1)$$,
  'unpublishing keeps published_at and bumps sequence'
);
select throws_ok($$update public.events set slug = 'nytt-navn' where slug = 'admin-utkast'$$,
  'P0001', 'slug is locked', 'slug stays locked after unpublish');
select is(pg_temp.affected($$delete from public.events where slug = 'admin-utkast'$$), 0,
  'a once-published meeting cannot be deleted');

-- Cancel is not an organizer action
select throws_ok($$update public.events set status = 'cancelled' where slug = 'admin-utkast'$$,
  'P0001', 'cancel not allowed', 'organizer cannot cancel');
select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at, status)
    select id, 'admin-avlyst', 'x', now(), now() + interval '1 hour', 'cancelled'
    from public.forums where slug = 'ksuitf'$$,
  'P0001', 'cancel not allowed', 'organizer cannot insert a cancelled meeting'
);

-- A cancelled meeting (cancelled by the trusted flow, here the superuser) stays cancelled
reset role;
update public.events set status = 'cancelled', invitation_sent_at = now() - interval '1 day'
where slug = 'avlyst-mote';
set local role authenticated;
select throws_ok($$update public.events set status = 'published' where slug = 'avlyst-mote'$$,
  'P0001', 'uncancel not allowed', 'organizer cannot un-cancel to published');
select throws_ok($$update public.events set status = 'draft' where slug = 'avlyst-mote'$$,
  'P0001', 'uncancel not allowed', 'organizer cannot hide a cancelled meeting as a draft');
select lives_ok($$update public.events set title = 'Avlyst møte (ny tittel)' where slug = 'avlyst-mote'$$,
  'organizer can still edit a cancelled meeting without changing its status');
reset role;
select throws_ok($$update public.events set status = 'draft' where slug = 'avlyst-mote'$$,
  'P0001', 'unpublish not allowed', 'cancelled to draft with invitations is refused for trusted roles too');
set local role authenticated;

-- Historical meetings
select lives_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at, status, is_historical, manual_attendee_count)
    select id, 'admin-historisk', 'Historisk', now() - interval '400 days', now() - interval '400 days' + interval '2 hours',
      'published', true, 12
    from public.forums where slug = 'ksuitf'$$,
  'organizer records a historical meeting'
);
select results_eq(
  $$select published_at = now(), sequence from public.events where slug = 'admin-historisk'$$,
  $$values (true, 0)$$,
  'historical meeting gets published_at on insert'
);
select throws_ok($$update public.events set status = 'draft' where slug = 'admin-historisk'$$,
  'P0001', 'unpublish not allowed', 'a historical meeting cannot be unpublished');
select is(pg_temp.affected($$delete from public.events where slug = 'admin-historisk'$$), 1,
  'a historical meeting can be deleted');

-- Never-published draft can be deleted
select lives_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    select id, 'admin-slett', 'Slettes', now() + interval '9 days', now() + interval '9 days 1 hour'
    from public.forums where slug = 'ksuitf'$$,
  'organizer inserts another draft'
);
select is(pg_temp.affected($$delete from public.events where slug = 'admin-slett'$$), 1,
  'a never-published draft can be deleted');

-- Cover check
select throws_ok(
  $$update public.events set cover_image_path = 'a/b/c.webp', cover_image_alt = '  ' where slug = 'admin-utkast'$$,
  '23514', null, 'a cover needs alt text (blank)'
);
select throws_ok(
  $$update public.events set cover_image_path = 'a/b/c.webp' where slug = 'admin-utkast'$$,
  '23514', null, 'a cover needs alt text (missing)'
);
select lives_ok(
  $$update public.events set cover_image_path = 'a/b/c.webp', cover_image_alt = 'Et bilde' where slug = 'admin-utkast'$$,
  'a cover with alt text is accepted'
);

-- Sequence and updated_at on a published meeting
select lives_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at, status)
    select id, 'admin-seq', 'Sekvens', now() + interval '11 days', now() + interval '11 days 2 hours', 'published'
    from public.forums where slug = 'ksuitf'$$,
  'organizer inserts a published meeting'
);
reset role;
set local session_replication_role = replica; -- age updated_at without firing the trigger
update public.events set updated_at = now() - interval '1 day' where slug = 'admin-seq';
set local session_replication_role = origin;
set local role authenticated;
select is((select sequence from public.events where slug = 'admin-seq'), 0, 'published meeting starts at sequence 0');
select lives_ok($$update public.events set title = 'Sekvens 2' where slug = 'admin-seq'$$,
  'organizer changes the title of a published meeting');
select results_eq(
  $$select sequence, updated_at = now() from public.events where slug = 'admin-seq'$$,
  $$values (1, true)$$,
  'title change on a published meeting bumps sequence and updated_at'
);
select lives_ok($$update public.events set manual_attendee_count = 5, cover_image_path = null where slug = 'admin-seq'$$,
  'organizer changes fields outside the calendar');
select is((select sequence from public.events where slug = 'admin-seq'), 1,
  'changes outside the calendar fields keep sequence');

-- Storage
select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    select 'event-covers', id || '/x/y.webp' from public.forums where slug = 'ksuitf'$$,
  'organizer uploads a cover into own forum folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    select 'event-covers', id || '/x/y.webp' from public.forums where slug = 'testforum'$$,
  '42501', null, 'organizer cannot upload into another forum folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('event-covers', 'not-a-uuid/y.webp')$$,
  '42501', null, 'a non-uuid folder is refused without a cast error'
);
-- Direct deletes are blocked by Storage's own trigger unless this is set; the Storage
-- API sets it, then RLS decides.
set local storage.allow_delete_query = 'true';
select is(
  pg_temp.affected($$delete from storage.objects where bucket_id = 'event-covers'
    and name = (select id from public.forums where slug = 'ksuitf') || '/x/y.webp'$$),
  1,
  'organizer deletes a cover in own forum folder'
);
select is(
  pg_temp.affected($$delete from storage.objects where bucket_id = 'event-covers'
    and name = (select id from public.forums where slug = 'testforum') || '/x/t.webp'$$),
  0,
  'organizer cannot delete a cover in another forum folder'
);
reset storage.allow_delete_query;
reset role;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'event-covers'
    and name = (select id from public.forums where slug = 'testforum') || '/x/t.webp'),
  1,
  'the other forum''s cover is still there'
);
set local role authenticated;

-- Organizer of testforum sees its draft
set local request.jwt.claims = '{"sub":"0e0e0000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  (select count(*)::int from public.events where slug = 'test-utkast'), 1,
  'organizer of testforum sees its draft'
);

-- Member of ksuitf ------------------------------------------------------------
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is(public.is_forum_organizer((select id from public.forums where slug = 'ksuitf')), false,
  'a member is not an organizer');
select is((select count(*)::int from public.events where status = 'draft'), 0, 'a member sees no drafts');
select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    select id, 'medlem-mote', 'x', now(), now() + interval '1 hour' from public.forums where slug = 'ksuitf'$$,
  '42501', null, 'a member cannot insert meetings'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    select 'event-covers', id || '/x/z.webp' from public.forums where slug = 'ksuitf'$$,
  '42501', null, 'a member cannot upload covers'
);

-- Signed-in user without a sub claim
set local request.jwt.claims = '{"role":"authenticated"}';
select is(public.is_forum_organizer((select id from public.forums where slug = 'ksuitf')), false,
  'no user means not an organizer');

-- Role owner counts, membership status does not matter
reset role;
update public.forum_memberships set role = 'owner', status = 'unsubscribed'
where profile_id = 'cccccccc-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000003","role":"authenticated"}';
select is(public.is_forum_organizer((select id from public.forums where slug = 'ksuitf')), true,
  'an owner is an organizer, whatever the membership status');

-- Anonymous visitors ----------------------------------------------------------
reset role;
set local request.jwt.claims = '{"role":"anon"}';
set local role anon;
select is((select count(*)::int from public.events where status = 'draft'), 0, 'anon sees no drafts');
select lives_ok($$select cover_image_path, cover_image_alt, updated_at, sequence from public.events$$,
  'anon reads cover, updated_at and sequence');
select throws_ok($$select published_at from public.events$$, '42501', null, 'anon cannot read published_at');
select throws_ok(
  $$select public.is_forum_organizer((select id from public.forums where slug = 'ksuitf'))$$,
  '42501', null, 'anon cannot call is_forum_organizer'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    select 'event-covers', id || '/x/a.webp' from public.forums where slug = 'ksuitf'$$,
  '42501', null, 'anon cannot upload covers'
);

select * from finish();
rollback;
