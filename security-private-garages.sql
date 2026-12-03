begin;
create or replace function public.join_family_garage(code text) returns uuid language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  select id into gid from public.garages where upper(join_code)=upper(trim(code)) and upper(join_code) not like 'PRIVATE-%' limit 1;
  if gid is null then raise exception 'That join code was not found'; end if;
  insert into public.garage_members (garage_id,user_id,role) values (gid,auth.uid(),'member') on conflict (garage_id,user_id) do nothing;
  return gid;
end $$;
revoke all on function public.join_family_garage(text), public.leave_family_garage(uuid) from public,anon;
grant execute on function public.join_family_garage(text), public.leave_family_garage(uuid) to authenticated;
revoke all on function public.rls_auto_enable() from public,anon,authenticated;
commit;
