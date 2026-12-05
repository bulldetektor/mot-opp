-- Profiles: one row per user with a confirmed e-mail (step 3, sign-in).
-- Created by trigger on auth.users, never by clients.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  name text not null default '' check (char_length(name) <= 100),
  company text check (char_length(company) <= 100),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Column grants: users read their profile and edit only name and company.
revoke all on public.profiles from anon, authenticated;
grant select (id, email, name, company, created_at) on public.profiles to authenticated;
grant update (name, company) on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- Create the profile when a user's e-mail is confirmed (on insert or on update).
create function public.handle_confirmed_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_confirmed_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  when (new.email_confirmed_at is not null)
  execute function public.handle_confirmed_user();

create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_confirmed_user();

-- Keep profiles.email in step with auth.users.email.
create function public.handle_user_email_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

revoke all on function public.handle_user_email_change() from public, anon, authenticated;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Backfill: users whose e-mail was confirmed before the triggers existed get their
-- profile now (the triggers only fire on insert or on confirmation).
insert into public.profiles (id, email)
select id, email
from auth.users
where email_confirmed_at is not null and email is not null
on conflict (id) do nothing;
