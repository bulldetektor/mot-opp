-- Forum memberships (step 4, join a forum): who follows which forum, and in what role.
-- Written only through follow_forum / unfollow_forum (and service_role).
create table public.forum_memberships (
  forum_id uuid not null references public.forums (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'organizer', 'owner')),
  status text not null check (status in ('pending', 'subscribed', 'unsubscribed')),
  status_reason text check (status_reason in ('user', 'hard_bounce', 'complaint')),
  consent_at timestamptz,
  source text not null check (source ~ '^[a-z0-9-]{1,32}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (forum_id, profile_id)
);

alter table public.forum_memberships enable row level security;

create policy "Users can read their own memberships"
  on public.forum_memberships
  for select
  to authenticated
  using (profile_id = (select auth.uid()));

revoke all on public.forum_memberships from anon, authenticated;
grant select on public.forum_memberships to authenticated;
grant all on public.forum_memberships to service_role;

-- Follow a forum: subscribe, with consent recorded now. Idempotent: an existing
-- subscription keeps its source, consent and role. Returns false for an unknown
-- or inactive forum, or without a signed-in user.
create function public.follow_forum(forum_slug text, member_source text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_forum_id uuid;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    return false;
  end if;

  select id into v_forum_id
  from public.forums
  where slug = forum_slug and is_active;

  if v_forum_id is null then
    return false;
  end if;

  insert into public.forum_memberships (forum_id, profile_id, status, consent_at, source)
  values (v_forum_id, v_user_id, 'subscribed', now(), member_source)
  on conflict (forum_id, profile_id) do update
    set status = 'subscribed',
        consent_at = now(),
        source = excluded.source,
        status_reason = null,
        updated_at = now()
    where public.forum_memberships.status <> 'subscribed';

  return true;
end;
$$;

-- Unfollow a forum. Idempotent. Returns false for an unknown or inactive forum,
-- or without a signed-in user.
create function public.unfollow_forum(forum_slug text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_forum_id uuid;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    return false;
  end if;

  select id into v_forum_id
  from public.forums
  where slug = forum_slug and is_active;

  if v_forum_id is null then
    return false;
  end if;

  update public.forum_memberships
  set status = 'unsubscribed',
      status_reason = 'user',
      updated_at = now()
  where forum_id = v_forum_id
    and profile_id = v_user_id
    and status <> 'unsubscribed';

  return true;
end;
$$;

revoke all on function public.follow_forum(text, text) from public, anon;
revoke all on function public.unfollow_forum(text) from public, anon;
grant execute on function public.follow_forum(text, text) to authenticated;
grant execute on function public.unfollow_forum(text) to authenticated;

-- Take the profile name from the sign-up form (raw_user_meta_data.name).
create or replace function public.handle_confirmed_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, name)
  values (
    new.id,
    new.email,
    btrim(left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 100))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
