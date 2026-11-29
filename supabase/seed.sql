-- Local development and test data only (never pushed to hosted projects).
insert into public.forums (slug, name, description, sender_name, is_active)
values
  ('testforum', 'Testforum', 'Et forum for testing.', 'Testforum', true),
  ('arkivert', 'Arkivert forum', 'Dette forumet er ikke aktivt.', 'Arkivert forum', false)
on conflict (slug) do nothing;
