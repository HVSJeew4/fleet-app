-- 0023_user_admin.sql
-- Change 010-excel-import-demo-polish / T8. Spec FR-17, FR-18, AC-8. Design D6.
--
-- User administration without invites: the login is created in Supabase
-- Authentication by hand, then the Owner or Fleet Manager adds the person here.
-- No service-role key is involved (CLAUDE.md rule 6).
--
-- 1. fn_guard_profile_change: a trigger on profiles that holds the role
--    ceiling for every path, RLS or definer function alike:
--      - nobody changes their own role or active flag;
--      - only an active Owner changes an Owner row or makes someone Owner;
--      - the last active Owner is never demoted, deactivated or deleted.
-- 2. fn_add_profile: add a profile for an existing login.
--
-- Errors carry a hint the console maps to text (lib/strings.ts):
--   own_change, owner_only (42501); last_owner, no_login, already_added (P0001);
--   name_required (22023).
--
-- REVERSE:
--   drop function if exists fn_add_profile(text, text, user_role, text);
--   drop trigger if exists profiles_guard_change on profiles;
--   drop function if exists fn_guard_profile_change();

-- ---------------------------------------------------------------------------
-- 1. Profile guard
-- ---------------------------------------------------------------------------
-- Security definer: it must count owners the caller cannot see (a Fleet
-- Manager sees no Owner row under RLS).
--
-- A null auth.uid() is a system path (SQL editor, migrations, the server-only
-- service role): the caller rules do not apply there, but the last-Owner rule
-- does, so nobody locks the client out of their own system by accident.
create or replace function fn_guard_profile_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_caller uuid := auth.uid();
  v_caller_is_owner boolean;
  v_removes_owner boolean;
begin
  if tg_op = 'UPDATE' and v_caller is not null then
    if v_caller = old.id
       and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
      raise exception 'you cannot change your own role or active status'
        using errcode = '42501', hint = 'own_change';
    end if;

    if old.role = 'owner' or new.role = 'owner' then
      select exists (
        select 1 from profiles where id = v_caller and role = 'owner' and is_active
      ) into v_caller_is_owner;
      if not v_caller_is_owner then
        raise exception 'only an owner may change an owner, or make someone owner'
          using errcode = '42501', hint = 'owner_only';
      end if;
    end if;
  end if;

  v_removes_owner := old.role = 'owner' and old.is_active
    and (tg_op = 'DELETE' or new.role <> 'owner' or not new.is_active);

  if v_removes_owner and not exists (
    select 1 from profiles where role = 'owner' and is_active and id <> old.id
  ) then
    raise exception 'the last active owner cannot be removed'
      using errcode = 'P0001', hint = 'last_owner';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

comment on function fn_guard_profile_change() is
  'Spec FR-18 (010). No own role/active change; Owner rows and the owner role are Owner-only; the last active Owner stays.';

create trigger profiles_guard_change
  before update or delete on profiles
  for each row execute function fn_guard_profile_change();

revoke execute on function fn_guard_profile_change() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Add a person
-- ---------------------------------------------------------------------------
-- Security definer: it reads auth.users to find the login, which no API role
-- can. Its own checks are the boundary, so they mirror the profiles policies
-- of 0007: an active Owner adds anyone; an active Fleet Manager adds anyone
-- but an Owner.
create or replace function fn_add_profile(
  p_email     text,
  p_full_name text,
  p_role      user_role,
  p_phone     text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_caller uuid := auth.uid();
  v_role   user_role := auth_role();
  v_id     uuid;
  v_email  text;
begin
  if not (auth_is_active() and v_role in ('owner', 'fleet_manager')) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_role = 'owner' and v_role <> 'owner' then
    raise exception 'only an owner may add an owner' using errcode = '42501', hint = 'owner_only';
  end if;
  if p_full_name is null or length(btrim(p_full_name)) = 0 or length(btrim(p_full_name)) > 120 then
    raise exception 'a full name is required' using errcode = '22023', hint = 'name_required';
  end if;

  select u.id, u.email into v_id, v_email
  from auth.users u
  where lower(u.email) = lower(btrim(p_email));
  if v_id is null then
    raise exception 'no login exists for this email' using errcode = 'P0001', hint = 'no_login';
  end if;
  if exists (select 1 from profiles where id = v_id) then
    raise exception 'this person has already been added' using errcode = 'P0001', hint = 'already_added';
  end if;

  insert into profiles (id, full_name, email, phone, role, is_active, created_by, updated_by)
  values (v_id, btrim(p_full_name), v_email, nullif(btrim(p_phone), ''), p_role, true, v_caller, v_caller);

  return v_id;
end;
$$;

comment on function fn_add_profile(text, text, user_role, text) is
  'Spec FR-17 (010). Adds a profile for an existing Supabase login; Owner adds anyone, Fleet Manager anyone but an Owner.';

revoke execute on function fn_add_profile(text, text, user_role, text) from public, anon;
grant  execute on function fn_add_profile(text, text, user_role, text) to authenticated;
