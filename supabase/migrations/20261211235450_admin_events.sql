-- Admin: meetings (step 5). Organizers (role organizer/owner in forum_memberships)
-- create, edit, publish, unpublish and delete their forum's meetings through RLS;
-- covers live in the public event-covers bucket under <forum_id>/<event_id>/….

-- New columns ------------------------------------------------------------------
alter table public.events
  add column cover_image_path text,
  add column cover_image_alt text,
  add column published_at timestamptz,
  add column updated_at timestamptz not null default now(),
  add column sequence int not null default 0,
  add constraint events_cover_alt_check
    check (cover_image_path is null or btrim(coalesce(cover_image_alt, '')) <> '');

-- Meetings that are already public were published at some point: lock their slug
-- and keep them from being deleted. Runs before the trigger exists.
update public.events
set published_at = created_at
where status in ('published', 'cancelled') and published_at is null;

-- Who organizes a forum -----------------------------------------------------------
-- True when the signed-in user has role organizer or owner in the forum.
-- Membership status is deliberately ignored: an organizer who unsubscribes from
-- e-mail still organizes.
create function public.is_forum_organizer(p_forum_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.forum_memberships m
    where m.forum_id = p_forum_id
      and m.profile_id = (select auth.uid())
      and m.role in ('organizer', 'owner')
  );
$$;

revoke all on function public.is_forum_organizer(uuid) from public, anon;
grant execute on function public.is_forum_organizer(uuid) to authenticated;

-- RLS for organizers ----------------------------------------------------------------
create policy "Organizers can read their forum's meetings"
  on public.events
  for select
  to authenticated
  using (public.is_forum_organizer(forum_id));

create policy "Organizers can create meetings in their forum"
  on public.events
  for insert
  to authenticated
  with check (public.is_forum_organizer(forum_id));

create policy "Organizers can edit their forum's meetings"
  on public.events
  for update
  to authenticated
  using (public.is_forum_organizer(forum_id))
  with check (public.is_forum_organizer(forum_id));

-- Only never-published or historical meetings can be deleted.
create policy "Organizers can delete unpublished or historical meetings"
  on public.events
  for delete
  to authenticated
  using (
    public.is_forum_organizer(forum_id)
    and (published_at is null or is_historical)
  );

-- Column grants ------------------------------------------------------------------------
-- invitation_sent_at, reminder_sent_at, published_at, sequence and updated_at are
-- never written by clients; forum_id, id and is_historical are fixed after insert.
grant select (cover_image_path, cover_image_alt, updated_at, sequence, published_at)
  on public.events to authenticated;
grant select (cover_image_path, cover_image_alt, updated_at, sequence)
  on public.events to anon;
grant insert (
  id, forum_id, slug, title, starts_at, ends_at, venue_name, venue_address, map_url,
  description_json, status, is_historical, manual_attendee_count, cover_image_path, cover_image_alt
) on public.events to authenticated;
grant update (
  slug, title, starts_at, ends_at, venue_name, venue_address, map_url,
  description_json, status, manual_attendee_count, cover_image_path, cover_image_alt
) on public.events to authenticated;
grant delete on public.events to authenticated;

-- Rules for every write ---------------------------------------------------------------
-- Security invoker on purpose: current_user is the client role (authenticated/anon)
-- for API writes and postgres/service_role for trusted paths.
create function public.events_admin_rules() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;

  if current_user in ('authenticated', 'anon') and new.status = 'cancelled' then
    if tg_op = 'INSERT' then
      raise exception 'cancel not allowed';
    elsif old.status <> 'cancelled' then
      raise exception 'cancel not allowed';
    end if;
  end if;

  -- Cancelling is a trusted flow with notifications: clients cannot undo it either,
  -- neither back to published nor hidden as a draft.
  if current_user in ('authenticated', 'anon') and tg_op = 'UPDATE'
     and old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'uncancel not allowed';
  end if;

  if tg_op = 'UPDATE' then
    if new.slug <> old.slug and old.published_at is not null then
      raise exception 'slug is locked';
    end if;

    if old.status in ('published', 'cancelled') and new.status = 'draft'
       and (old.invitation_sent_at is not null or old.is_historical) then
      raise exception 'unpublish not allowed';
    end if;

    new.updated_at := now();

    -- Calendar revision (ICS SEQUENCE): only once subscribers may have the meeting.
    if old.published_at is not null
       and (new.title, new.starts_at, new.ends_at, new.venue_name, new.venue_address,
            new.map_url, new.description_json, new.status)
           is distinct from
           (old.title, old.starts_at, old.ends_at, old.venue_name, old.venue_address,
            old.map_url, old.description_json, old.status) then
      new.sequence := old.sequence + 1;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.events_admin_rules() from public, anon, authenticated;

create trigger events_admin_rules
  before insert or update on public.events
  for each row
  execute function public.events_admin_rules();

-- Cover images ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', true, 5242880, '{image/jpeg,image/png,image/webp}')
on conflict (id) do nothing;

-- The forum id from an object path <forum_id>/<event_id>/<file>, or null when the
-- first segment is not a uuid (never a cast error).
create function public.cover_forum_id(name text) returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then split_part(name, '/', 1)::uuid
  end;
$$;

revoke all on function public.cover_forum_id(text) from public, anon;
grant execute on function public.cover_forum_id(text) to authenticated;

create policy "Organizers can read their forum's covers"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'event-covers' and public.is_forum_organizer(public.cover_forum_id(name)));

create policy "Organizers can upload their forum's covers"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'event-covers' and public.is_forum_organizer(public.cover_forum_id(name)));

create policy "Organizers can replace their forum's covers"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'event-covers' and public.is_forum_organizer(public.cover_forum_id(name)))
  with check (bucket_id = 'event-covers' and public.is_forum_organizer(public.cover_forum_id(name)));

create policy "Organizers can delete their forum's covers"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'event-covers' and public.is_forum_organizer(public.cover_forum_id(name)));
