-- Deployed to the Wrenchbook Supabase project.  Owner controls run as the
-- function owner and verify auth.uid(); clients must never receive admin keys.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.guard_garage_metadata() returns trigger language plpgsql set search_path='' as $$
begin
  if current_user in ('authenticated','anon') then
    if new.owner_id is distinct from old.owner_id or new.id is distinct from old.id or new.join_code is distinct from old.join_code then
      raise exception 'Only an owner transfer can change garage ownership or join code';
    end if;
    if new.name is distinct from old.name and old.owner_id is distinct from (select auth.uid()) then
      raise exception 'Only the garage owner can rename it';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists wrenchbook_guard_garage_metadata on public.garages;
create trigger wrenchbook_guard_garage_metadata before update on public.garages for each row execute function private.guard_garage_metadata();
create or replace function public.wrenchbook_garage_members(p_garage uuid) returns table(member_id uuid, email text, role text) language plpgsql security definer set search_path='' as $$
begin
  if (select auth.uid()) is null or not exists(select 1 from public.garages g where g.id=p_garage and g.owner_id=(select auth.uid())) then raise exception 'Only the owner can manage this garage'; end if;
  return query select m.user_id,u.email::text,m.role from public.garage_members m join auth.users u on u.id=m.user_id where m.garage_id=p_garage order by u.email;
end $$;
create or replace function public.wrenchbook_transfer_garage(p_garage uuid,p_new_owner uuid) returns void language plpgsql security definer set search_path='' as $$
declare old_owner uuid;
begin
  select g.owner_id into old_owner from public.garages g where g.id=p_garage for update;
  if (select auth.uid()) is null or old_owner is distinct from (select auth.uid()) then raise exception 'Only the garage owner can transfer ownership'; end if;
  if p_new_owner is null or p_new_owner=old_owner or not exists(select 1 from public.garage_members m where m.garage_id=p_garage and m.user_id=p_new_owner) then raise exception 'Choose another existing garage member'; end if;
  insert into public.garage_members(garage_id,user_id,role) values(p_garage,old_owner,'member') on conflict(garage_id,user_id) do update set role='member';
  update public.garage_members set role='owner' where garage_id=p_garage and user_id=p_new_owner;
  update public.garages set owner_id=p_new_owner where id=p_garage;
end $$;
create or replace function public.wrenchbook_delete_garage(p_garage uuid) returns void language plpgsql security definer set search_path='' as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first'; end if;
  delete from public.garages where id=p_garage and owner_id=(select auth.uid());
  if not found then raise exception 'Only the garage owner can delete this garage'; end if;
end $$;
create or replace function public.wrenchbook_remove_garage_member(p_garage uuid,p_member uuid) returns text language plpgsql security definer set search_path='' as $$
declare current_owner uuid; new_code text;
begin
  select g.owner_id into current_owner from public.garages g where g.id=p_garage for update;
  if (select auth.uid()) is null or current_owner is distinct from (select auth.uid()) then raise exception 'Only the garage owner can remove members'; end if;
  if p_member is null or p_member=current_owner then raise exception 'The garage owner cannot be removed'; end if;
  delete from public.garage_members where garage_id=p_garage and user_id=p_member;
  if not found then raise exception 'This person is no longer a member'; end if;
  new_code:='JP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  update public.garages set join_code=new_code where id=p_garage;
  return new_code;
end $$;
revoke all on function public.wrenchbook_remove_garage_member(uuid,uuid) from public,anon;
grant execute on function public.wrenchbook_remove_garage_member(uuid,uuid) to authenticated;
create or replace function public.wrenchbook_delete_my_account() returns void language plpgsql security definer set search_path='' as $$
declare caller uuid:=(select auth.uid()); signed_in timestamptz;
begin
  if caller is null then raise exception 'Sign in first'; end if;
  select last_sign_in_at into signed_in from auth.users where id=caller for update;
  if not found then raise exception 'Account not found'; end if;
  if signed_in is null or signed_in < now()-interval '10 minutes' then raise exception 'Sign in again before deleting your account'; end if;
  if exists(select 1 from public.garages where owner_id=caller) then raise exception 'Transfer or delete every garage you own before deleting your account'; end if;
  if exists(select 1 from storage.objects where owner=caller or owner_id=caller::text) then raise exception 'This account has stored files. Contact support before deleting the account'; end if;
  delete from auth.users where id=caller;
end $$;
revoke all on function public.wrenchbook_garage_members(uuid),public.wrenchbook_transfer_garage(uuid,uuid),public.wrenchbook_delete_garage(uuid),public.wrenchbook_delete_my_account() from public,anon;
grant execute on function public.wrenchbook_garage_members(uuid),public.wrenchbook_transfer_garage(uuid,uuid),public.wrenchbook_delete_garage(uuid),public.wrenchbook_delete_my_account() to authenticated;
commit;
