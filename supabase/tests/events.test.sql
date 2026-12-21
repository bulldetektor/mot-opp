-- Events: public visibility (RLS + column grants) and constraints.
-- Relies on data from supabase/seed.sql.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

select has_table('public', 'events', 'events table exists');

-- Anonymous visitors: published/cancelled meetings of active forums only, read-only
set local role anon;

select results_eq(
  $$select f.slug || '/' || e.slug from public.events e
    join public.forums f on f.id = e.forum_id order by 1$$,
  array['e2e-admin/rsvp-me', 'e2e-admin/rsvp-mote', 'e2e-admin/rsvp-tidligere', 'ksuitf/avlyst-mote', 'ksuitf/julemote', 'ksuitf/var-2026', 'testforum/julemote'],
  'anon sees published and cancelled meetings of active forums only'
);
select throws_ok($$select invitation_sent_at from public.events$$, '42501', null, 'anon cannot read invitation_sent_at');
select throws_ok($$select reminder_sent_at from public.events$$, '42501', null, 'anon cannot read reminder_sent_at');
select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    values (gen_random_uuid(), 'x', 'x', now(), now() + interval '1 hour')$$,
  '42501', null, 'anon cannot insert'
);
select throws_ok($$update public.events set title = 'x'$$, '42501', null, 'anon cannot update');
select throws_ok($$delete from public.events$$, '42501', null, 'anon cannot delete');

reset role;

-- Helper: insert a meeting into ksuitf with one column overridden
create function pg_temp.insert_event(p_slug text, p_extra text default '') returns void
language plpgsql as $fn$
begin
  execute format(
    $q$insert into public.events (forum_id, slug, title, starts_at, ends_at %s)
       select id, %L, 'Test', now(), now() + interval '1 hour' %s from public.forums where slug = 'ksuitf'$q$,
    case when p_extra = '' then '' else ', ' || split_part(p_extra, '=', 1) end,
    p_slug,
    case when p_extra = '' then '' else ', ' || split_part(p_extra, '=', 2) end
  );
end;
$fn$;

select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    select id, 'feil-tid', 'x', now(), now() from public.forums where slug = 'ksuitf'$$,
  '23514', null, 'ends_at must be after starts_at'
);
select throws_ok($$select pg_temp.insert_event('s1', $x$status='archived'$x$)$$, '23514', null, 'status must be known');
select throws_ok($$select pg_temp.insert_event('s2', 'manual_attendee_count=-1')$$, '23514', null, 'attendee count cannot be negative');
select throws_ok($$select pg_temp.insert_event('s3', $x$map_url='javascript:alert(1)'$x$)$$, '23514', null, 'map_url must be http(s)');
select throws_ok($$select pg_temp.insert_event('Julemøte')$$, '23514', null, 'slug must be lowercase ascii');
select throws_ok($$select pg_temp.insert_event('admin')$$, '23514', null, 'slug admin is reserved');
select throws_ok($$select pg_temp.insert_event('join')$$, '23514', null, 'slug join is reserved');
select throws_ok($$select pg_temp.insert_event('calendar')$$, '23514', null, 'slug calendar is reserved');
select lives_ok($$select pg_temp.insert_event('bli-med')$$, 'old Norwegian route name bli-med is an ordinary slug');
select throws_ok($$select pg_temp.insert_event('a b')$$, '23514', null, 'slug cannot contain spaces');
select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    select id, 'x', ' ', now(), now() + interval '1 hour' from public.forums where slug = 'ksuitf'$$,
  '23514', null, 'title cannot be blank'
);
select throws_ok($$select pg_temp.insert_event('julemote')$$, '23505', null, 'slug is unique per forum');
select throws_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    values (gen_random_uuid(), 'x', 'x', now(), now() + interval '1 hour')$$,
  '23503', null, 'forum must exist'
);
select lives_ok($$select pg_temp.insert_event('uten-kart', 'map_url=null')$$, 'map_url may be null');
select lives_ok(
  $$insert into public.events (forum_id, slug, title, starts_at, ends_at)
    select id, 'var-2026', 'Samme slug, annet forum', now(), now() + interval '1 hour'
    from public.forums where slug = 'testforum'$$,
  'the same slug can be used in another forum'
);

select * from finish();
rollback;
