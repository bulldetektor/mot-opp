-- RSVPs (step 6): who is going to which meeting.
-- Written only through public.rsvp (and service_role). profile_id is set null when a
-- user is deleted, so the going count survives.
create table public.rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  response text not null check (response in ('going', 'not_going')),
  is_anonymous boolean not null default false,
  responded_at timestamptz not null default now()
);

create unique index rsvps_event_profile_key on public.rsvps (event_id, profile_id)
  where profile_id is not null;
create index rsvps_event_id_idx on public.rsvps (event_id);
create index rsvps_profile_id_idx on public.rsvps (profile_id);

alter table public.rsvps enable row level security;

create policy "Users and forum organizers can read RSVPs"
  on public.rsvps
  for select
  to authenticated
  using (
    profile_id = (select auth.uid())
    or exists (
      select 1
      from public.events e
      where e.id = event_id
        and public.is_forum_organizer(e.forum_id)
    )
  );

revoke all on public.rsvps from anon, authenticated;
grant select on public.rsvps to authenticated;
grant all on public.rsvps to service_role;

-- RSVP to a meeting, or withdraw. Returns 'ok', 'not_found' (no user, unknown event or
-- a draft), 'closed' (cancelled, historical or already started; also for withdrawing),
-- 'name_required' or 'invalid_name' (going, with no stored profile name and a missing
-- or too long name). The name is only stored while the profile name is empty.
create function public.rsvp(
  p_event_id uuid,
  p_going boolean,
  p_anonymous boolean,
  p_name text default null
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_event public.events;
  v_profile_name text;
  v_new_name text;
begin
  if v_user_id is null then
    return 'not_found';
  end if;

  select * into v_event
  from public.events e
  where e.id = p_event_id
    and e.status <> 'draft'
    and exists (select 1 from public.forums f where f.id = e.forum_id and f.is_active);

  if not found then
    return 'not_found';
  end if;

  if v_event.status = 'cancelled' or v_event.is_historical or now() >= v_event.starts_at then
    return 'closed';
  end if;

  if p_going is true then
    select name into v_profile_name from public.profiles where id = v_user_id;
    if not found then
      return 'not_found';
    end if;

    if v_profile_name = '' then
      v_new_name := btrim(coalesce(p_name, ''));
      if v_new_name = '' then
        return 'name_required';
      end if;
      if char_length(v_new_name) > 100 then
        return 'invalid_name';
      end if;
      update public.profiles set name = v_new_name where id = v_user_id and name = '';
    end if;

    insert into public.rsvps (event_id, profile_id, response, is_anonymous, responded_at)
    values (p_event_id, v_user_id, 'going', coalesce(p_anonymous, false), now())
    on conflict (event_id, profile_id) where profile_id is not null
    do update set
      response = 'going',
      is_anonymous = excluded.is_anonymous,
      responded_at = case when public.rsvps.response = 'going' then public.rsvps.responded_at else now() end;
  else
    update public.rsvps
    set response = 'not_going', responded_at = now()
    where event_id = p_event_id and profile_id = v_user_id;
  end if;

  return 'ok';
end;
$$;

-- Number of going RSVPs per published or cancelled meeting (public). Meetings without
-- going RSVPs are omitted.
create function public.event_rsvp_counts(p_event_ids uuid[])
returns table (event_id uuid, going integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.event_id, count(*)::int
  from public.rsvps r
  join public.events e on e.id = r.event_id
  join public.forums f on f.id = e.forum_id and f.is_active
  where r.event_id = any (p_event_ids)
    and r.response = 'going'
    and e.status in ('published', 'cancelled')
  group by r.event_id;
$$;

-- Who is going to an upcoming published meeting, for signed-in users. Anonymous
-- attendees have no name, except to themselves.
create function public.event_attendees_public(p_event_id uuid)
returns table (name text, is_self boolean, is_anonymous boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when r.profile_id is null or (r.is_anonymous and r.profile_id is distinct from (select auth.uid()))
        then null
      else p.name
    end,
    coalesce(r.profile_id = (select auth.uid()), false),
    r.is_anonymous or r.profile_id is null
  from public.rsvps r
  join public.events e on e.id = r.event_id
  join public.forums f on f.id = e.forum_id and f.is_active
  left join public.profiles p on p.id = r.profile_id
  where r.event_id = p_event_id
    and r.response = 'going'
    and e.status = 'published'
    and not e.is_historical
    and now() < e.ends_at
  order by r.responded_at, r.id;
$$;

-- Full attendee list for the forum's organizers (names, e-mail, company, anonymity).
create function public.event_attendee_list(p_event_id uuid)
returns table (name text, email text, company text, is_anonymous boolean, responded_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(p.name, 'Slettet bruker'),
    p.email,
    p.company,
    r.is_anonymous,
    r.responded_at
  from public.rsvps r
  join public.events e on e.id = r.event_id
  left join public.profiles p on p.id = r.profile_id
  where r.event_id = p_event_id
    and r.response = 'going'
    and public.is_forum_organizer(e.forum_id)
  order by r.responded_at, r.id;
$$;

revoke all on function public.rsvp(uuid, boolean, boolean, text) from public, anon;
revoke all on function public.event_rsvp_counts(uuid[]) from public;
revoke all on function public.event_attendees_public(uuid) from public, anon;
revoke all on function public.event_attendee_list(uuid) from public, anon;
grant execute on function public.rsvp(uuid, boolean, boolean, text) to authenticated;
grant execute on function public.event_rsvp_counts(uuid[]) to anon, authenticated;
grant execute on function public.event_attendees_public(uuid) to authenticated;
grant execute on function public.event_attendee_list(uuid) to authenticated;
