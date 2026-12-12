-- Make a person an organizer of a forum (the first organizer of a forum).
--
-- Run by hand in the Supabase SQL editor (production). Replace the two values
-- below: the person's e-mail address and the forum slug.
--
-- The person must have joined the forum first (/<forum>/join). This only changes
-- the role of an existing membership row with role 'member'. If the person has
-- not joined, nothing is changed and the result is empty (0 rows). One returned
-- row = success. Owners and existing organizers are left as they are (0 rows): an
-- owner is never demoted.
update public.forum_memberships m
set role = 'organizer', updated_at = now()
from public.profiles p, public.forums f
where m.profile_id = p.id
  and m.forum_id = f.id
  and lower(p.email) = lower('din@epost.no')
  and f.slug = 'ksuitf'
  and m.role = 'member'
returning f.slug as forum, p.email, m.role, m.status;
