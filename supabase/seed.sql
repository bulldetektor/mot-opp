-- Local development and test data only (never pushed to hosted projects).
insert into public.forums (slug, name, description, sender_name, is_active)
values
  ('testforum', 'Testforum', 'Et forum for testing.', 'Testforum', true),
  ('arkivert', 'Arkivert forum', 'Dette forumet er ikke aktivt.', 'Arkivert forum', false),
  -- Only the admin e2e tests create and publish meetings here, so the other forums'
  -- public lists stay exact.
  ('e2e-admin', 'E2E-forum', 'Et forum for ende-til-ende-tester av møteadministrasjonen.',
    'E2E-forum', true)
on conflict (slug) do nothing;

-- Meetings, with dates relative to now() so tests never go stale.
insert into public.events (
  forum_id, slug, title, starts_at, ends_at, venue_name, venue_address, venue_postal_code, venue_city, directions, map_url,
  description_json, status, is_historical, manual_attendee_count
)
select f.id, e.slug, e.title, e.starts_at, e.starts_at + e.duration, e.venue_name, e.venue_address, e.venue_postal_code, e.venue_city, e.directions,
  e.map_url, e.description_json::jsonb, e.status, e.is_historical, e.manual_attendee_count
from (values
  ('ksuitf', 'julemote', 'Julemøte med lynforedrag',
    date_trunc('day', now()) + interval '14 days 17 hours', interval '2 hours 30 minutes',
    'Kristiansund bibliotek', 'Kaibakken 1', '6509', 'Kristiansund',
    'Inngang fra Kaibakken. Møterommet er i 2. etasje.',
    'https://www.openstreetmap.org/?mlat=63.11&mlon=7.73',
    '{"type":"doc","content":[
      {"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Program"}]},
      {"type":"bulletList","content":[
        {"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Lynforedrag"}]}]},
        {"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Gløgg"},{"type":"text","text":" og pepperkaker"}]}]}
      ]},
      {"type":"paragraph","content":[{"type":"text","text":"Les mer på "},{"type":"text","marks":[{"type":"link","attrs":{"href":"https://example.org"}}],"text":"example.org"},{"type":"text","text":"."}]}
    ]}',
    'published', false, null::int),
  ('ksuitf', 'var-2026', 'Vårmøte 2026',
    date_trunc('day', now()) - interval '200 days' + interval '16 hours', interval '2 hours',
    'Campus Kristiansund', '', '', '', '', null,
    '{"type":"doc","content":[]}', 'published', true, 42),
  ('ksuitf', 'avlyst-mote', 'Avlyst møte',
    date_trunc('day', now()) + interval '30 days 17 hours', interval '2 hours',
    'Kristiansund bibliotek', '', '', '', '', null,
    '{"type":"doc","content":[]}', 'cancelled', false, null),
  ('ksuitf', 'utkast', 'Hemmelig utkast',
    date_trunc('day', now()) + interval '20 days 17 hours', interval '2 hours',
    '', '', '', '', '', null,
    '{"type":"doc","content":[]}', 'draft', false, null),
  ('testforum', 'julemote', 'Testforumets julemøte',
    date_trunc('day', now()) + interval '10 days 17 hours', interval '2 hours',
    'Testlokalet', '', '', '', '', null,
    '{"type":"doc","content":[]}', 'published', false, null),
  ('e2e-admin', 'rsvp-mote', 'RSVP-møte',
    date_trunc('day', now()) + interval '21 days 17 hours', interval '2 hours',
    'Testlokalet', '', '', '', '', null,
    '{"type":"doc","content":[]}', 'published', false, null),
  ('e2e-admin', 'rsvp-me', 'Mitt RSVP-møte',
    date_trunc('day', now()) + interval '22 days 17 hours', interval '2 hours',
    'Testlokalet', '', '', '', '', null,
    '{"type":"doc","content":[]}', 'published', false, null),
  ('e2e-admin', 'rsvp-tidligere', 'Tidligere RSVP-møte',
    date_trunc('day', now()) - interval '30 days' + interval '17 hours', interval '2 hours',
    'Testlokalet', '', '', '', '', null,
    '{"type":"doc","content":[]}', 'published', false, null),
  ('arkivert', 'gammelt', 'Møte i arkivert forum',
    date_trunc('day', now()) + interval '5 days 17 hours', interval '2 hours',
    '', '', '', '', '', null,
    '{"type":"doc","content":[]}', 'published', false, null)
) as e(forum_slug, slug, title, starts_at, duration, venue_name, venue_address, venue_postal_code, venue_city, directions, map_url,
       description_json, status, is_historical, manual_attendee_count)
join public.forums f on f.slug = e.forum_slug
on conflict (forum_id, slug) do nothing;

-- A cancelled meeting was published before it was cancelled (the trigger only
-- stamps published_at for status published).
update public.events set published_at = created_at
where status = 'cancelled' and published_at is null;

-- Organizers: real auth users (with e-mail identities) so the magic-link flow signs
-- them in. Profiles come from the on_auth_user_created trigger.
-- GoTrue cannot read NULL in the token columns, hence the empty strings.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', '0e0e0000-0000-4000-8000-000000000001',
    'authenticated', 'authenticated', 'arrangor@ksuitf.test', '', now(),
    '{"provider":"email","providers":["email"]}', '{"name":"Arrangør KSU"}', now(), now(),
    '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '0e0e0000-0000-4000-8000-000000000002',
    'authenticated', 'authenticated', 'arrangor@testforum.test', '', now(),
    '{"provider":"email","providers":["email"]}', '{"name":"Arrangør Test"}', now(), now(),
    '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '0e0e0000-0000-4000-8000-000000000003',
    'authenticated', 'authenticated', 'arrangor@e2e-admin.test', '', now(),
    '{"provider":"email","providers":["email"]}', '{"name":"Arrangør E2E"}', now(), now(),
    '', '', '', '')
on conflict (id) do nothing;

insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
select u.id::text, u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now()
from auth.users u
where u.id in (
  '0e0e0000-0000-4000-8000-000000000001',
  '0e0e0000-0000-4000-8000-000000000002',
  '0e0e0000-0000-4000-8000-000000000003'
)
on conflict do nothing;

insert into public.forum_memberships (forum_id, profile_id, role, status, consent_at, source)
select f.id, m.profile_id::uuid, 'organizer', 'subscribed', now(), 'signup'
from (values
  ('ksuitf', '0e0e0000-0000-4000-8000-000000000001'),
  ('testforum', '0e0e0000-0000-4000-8000-000000000002'),
  ('e2e-admin', '0e0e0000-0000-4000-8000-000000000003')
) as m(forum_slug, profile_id)
join public.forums f on f.slug = m.forum_slug
on conflict (forum_id, profile_id) do nothing;

-- RSVP attendees: auth users without sign-in identities (profiles come from the
-- trigger), going to the RSVP meetings of the e2e-admin forum. Synlig responds first.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', '0e0e0000-0000-4000-8000-000000000011',
    'authenticated', 'authenticated', 'synlig@e2e-admin.test', '', now(),
    '{"provider":"email","providers":["email"]}', '{"name":"Synlig Deltaker"}', now(), now(),
    '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '0e0e0000-0000-4000-8000-000000000012',
    'authenticated', 'authenticated', 'anonym@e2e-admin.test', '', now(),
    '{"provider":"email","providers":["email"]}', '{"name":"Anonym Deltaker"}', now(), now(),
    '', '', '', '')
on conflict (id) do nothing;

insert into public.rsvps (event_id, profile_id, response, is_anonymous, responded_at)
select e.id, r.profile_id::uuid, 'going', r.is_anonymous, now() - r.age
from (values
  ('rsvp-mote', '0e0e0000-0000-4000-8000-000000000011', false, interval '2 hours'),
  ('rsvp-mote', '0e0e0000-0000-4000-8000-000000000012', true, interval '1 hour'),
  ('rsvp-tidligere', '0e0e0000-0000-4000-8000-000000000011', false, interval '31 days')
) as r(event_slug, profile_id, is_anonymous, age)
join public.events e on e.slug = r.event_slug
join public.forums f on f.id = e.forum_id and f.slug = 'e2e-admin'
on conflict (event_id, profile_id) where profile_id is not null do nothing;
