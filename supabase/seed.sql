-- Local development and test data only (never pushed to hosted projects).
insert into public.forums (slug, name, description, sender_name, is_active)
values
  ('testforum', 'Testforum', 'Et forum for testing.', 'Testforum', true),
  ('arkivert', 'Arkivert forum', 'Dette forumet er ikke aktivt.', 'Arkivert forum', false)
on conflict (slug) do nothing;

-- Meetings, with dates relative to now() so tests never go stale.
insert into public.events (
  forum_id, slug, title, starts_at, ends_at, venue_name, venue_address, map_url,
  description_json, status, is_historical, manual_attendee_count
)
select f.id, e.slug, e.title, e.starts_at, e.starts_at + e.duration, e.venue_name, e.venue_address,
  e.map_url, e.description_json::jsonb, e.status, e.is_historical, e.manual_attendee_count
from (values
  ('ksuitf', 'julemote', 'Julemøte med lynforedrag',
    date_trunc('day', now()) + interval '14 days 17 hours', interval '2 hours 30 minutes',
    'Kristiansund bibliotek', 'Kaibakken 1, 6509 Kristiansund',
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
    'Campus Kristiansund', '', null,
    '{"type":"doc","content":[]}', 'published', true, 42),
  ('ksuitf', 'avlyst-mote', 'Avlyst møte',
    date_trunc('day', now()) + interval '30 days 17 hours', interval '2 hours',
    'Kristiansund bibliotek', '', null,
    '{"type":"doc","content":[]}', 'cancelled', false, null),
  ('ksuitf', 'utkast', 'Hemmelig utkast',
    date_trunc('day', now()) + interval '20 days 17 hours', interval '2 hours',
    '', '', null,
    '{"type":"doc","content":[]}', 'draft', false, null),
  ('testforum', 'julemote', 'Testforumets julemøte',
    date_trunc('day', now()) + interval '10 days 17 hours', interval '2 hours',
    'Testlokalet', '', null,
    '{"type":"doc","content":[]}', 'published', false, null),
  ('arkivert', 'gammelt', 'Møte i arkivert forum',
    date_trunc('day', now()) + interval '5 days 17 hours', interval '2 hours',
    '', '', null,
    '{"type":"doc","content":[]}', 'published', false, null)
) as e(forum_slug, slug, title, starts_at, duration, venue_name, venue_address, map_url,
       description_json, status, is_historical, manual_attendee_count)
join public.forums f on f.slug = e.forum_slug
on conflict (forum_id, slug) do nothing;
