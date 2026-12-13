-- Free NYC admin: database setup.
-- Run once in the Free NYC Supabase project: SQL Editor -> New query ->
-- paste -> Run. Safe to run more than once.
--
-- Free NYC's own policies only let people read their own profile, searches
-- and saves. These add read access for superadmins, plus the edit/delete
-- access the admin's Suggestions page uses.

alter table public.profiles
  add column if not exists is_superadmin boolean not null default false;

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select is_superadmin from public.profiles where id = auth.uid()),
    false
  );
$$;

revoke all on function public.is_superadmin() from public;
grant execute on function public.is_superadmin() to anon, authenticated;

-- Read everything, and fix or remove bad suggestions. Tables that aren't
-- found are skipped; the result lists what was done to each one.
create temporary table if not exists admin_setup_report (table_name text, result text);
truncate admin_setup_report;

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'generations', 'suggestions', 'votes', 'saved_suggestions'] loop
    if to_regclass('public.' || t) is null then
      insert into admin_setup_report values (t, 'NOT FOUND in public schema, skipped');
      continue;
    end if;
    execute format('drop policy if exists %I on public.%I', 'Superadmins read all ' || t, t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_superadmin())',
      'Superadmins read all ' || t, t
    );
    insert into admin_setup_report values (t, 'read policy added');
  end loop;

  if to_regclass('public.suggestions') is not null then
    drop policy if exists "Superadmins update suggestions" on public.suggestions;
    create policy "Superadmins update suggestions" on public.suggestions
      for update to authenticated
      using (public.is_superadmin()) with check (public.is_superadmin());

    drop policy if exists "Superadmins delete suggestions" on public.suggestions;
    create policy "Superadmins delete suggestions" on public.suggestions
      for delete to authenticated using (public.is_superadmin());

    update admin_setup_report set result = result || ' + update/delete policies'
      where table_name = 'suggestions';
  end if;
end;
$$;

-- Shows which tables were set up, plus where any table named like these lives.
select r.table_name, r.result,
  (select string_agg(table_schema || '.' || i.table_name, ', ')
     from information_schema.tables i
     where i.table_name = r.table_name) as found_in
from admin_setup_report r;

-- Account emails and sign-in dates live in auth.users, which the website
-- can't read. This returns them only when the caller is a superadmin.
create or replace function public.admin_list_users()
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz)
language sql
stable
security definer
set search_path = public, auth
as $$
  select u.id, u.email::text, u.created_at, u.last_sign_in_at
  from auth.users u
  where public.is_superadmin();
$$;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

-- If you aren't a superadmin yet, replace the email and run this line:
--
-- update public.profiles
--   set is_superadmin = true
--   where id = (select id from auth.users where email = 'you@example.com');
