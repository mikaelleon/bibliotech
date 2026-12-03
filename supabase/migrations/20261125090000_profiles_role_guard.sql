-- Fix: profiles_keep_own_role (002) selected from public.profiles inside a policy on public.profiles.
-- Postgres rejects that with "infinite recursion detected in policy for relation profiles", so every
-- update a signed-in user made to their own profile failed, including changing their display name.
--
-- The policy was redundant: 002 already revokes UPDATE (role) from anon and authenticated, so the
-- column cannot be written through the Data API. This keeps that protection and adds a second
-- layer that does not read the table: a trigger that refuses any role change made by an API role.
-- Security definer functions (admin_set_user_role) and the secret key run as other roles and pass.
--
-- Rollback: drop trigger profiles_guard_role on public.profiles;
--           drop function public.guard_profile_role();

drop policy if exists profiles_keep_own_role on public.profiles;

create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and current_user in ('anon', 'authenticated') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if new.id is distinct from old.id and current_user in ('anon', 'authenticated') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_profile_role() from public, anon, authenticated;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();
