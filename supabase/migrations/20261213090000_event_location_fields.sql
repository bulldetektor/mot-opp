-- Meetings: postal code, town and directions next to the street address, so the
-- admin form can split the address (and map/calendar can use the parts).

alter table public.events
  add column venue_postal_code text not null default ''
    check (venue_postal_code ~ '^([0-9]{4})?$'),
  add column venue_city text not null default '',
  add column directions text not null default ''
    check (char_length(directions) <= 1000);

-- Splits 'Street 1, 6509 Town' into its parts; anything else stays the street.
create function public.venue_address_parts(
  addr text, out street text, out postal_code text, out city text
) returns record
language sql
immutable
set search_path = ''
as $$
  select
    case when m is null then addr else m[1] end,
    case when m is null then '' else m[2] end,
    case when m is null then '' else m[3] end
  from (select regexp_match(addr, '^(.*), ([0-9]{4}) (.+)$') as m) s;
$$;

revoke all on function public.venue_address_parts(text) from public, anon, authenticated;

-- Backfill existing meetings. The split is not an edit: keep the trigger from
-- bumping sequence or updated_at.
alter table public.events disable trigger events_admin_rules;

update public.events
set venue_address = (public.venue_address_parts(venue_address)).street,
    venue_postal_code = (public.venue_address_parts(venue_address)).postal_code,
    venue_city = (public.venue_address_parts(venue_address)).city
where venue_postal_code = '' and venue_address ~ '^(.*), ([0-9]{4}) (.+)$';

alter table public.events enable trigger events_admin_rules;

-- Grants ---------------------------------------------------------------------------
grant select (venue_postal_code, venue_city, directions) on public.events to anon, authenticated;
grant insert (venue_postal_code, venue_city, directions) on public.events to authenticated;
grant update (venue_postal_code, venue_city, directions) on public.events to authenticated;

-- Calendar revision also covers the new fields -------------------------------------
create or replace function public.events_admin_rules() returns trigger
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
            new.venue_postal_code, new.venue_city, new.directions,
            new.map_url, new.description_json, new.status)
           is distinct from
           (old.title, old.starts_at, old.ends_at, old.venue_name, old.venue_address,
            old.venue_postal_code, old.venue_city, old.directions,
            old.map_url, old.description_json, old.status) then
      new.sequence := old.sequence + 1;
    end if;
  end if;

  return new;
end;
$$;
