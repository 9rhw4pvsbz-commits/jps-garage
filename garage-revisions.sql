-- Track changes without transferring the garage contents during each check.
begin;
alter table public.garages add column if not exists rv_revision bigint not null default 0;
create or replace function private.redline_bump_garage_revision() returns trigger
language plpgsql set search_path='' as $$
begin
 new.rv_revision:=old.rv_revision+1;
 return new;
end $$;
revoke all on function private.redline_bump_garage_revision() from public,anon,authenticated;
create or replace trigger redline_garage_revision before update on public.garages for each row execute function private.redline_bump_garage_revision();
do $$
declare f record; definition text; changed text; n integer:=0;
begin
 for f in select p.oid,p.proname from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace where ns.nspname='public' and p.proname in ('redline_save_item','redline_edit_service','redline_save_upgrade','redline_save_list_item','redline_patch_car','redline_delete_vehicle','redline_reorder_cars') loop
  definition:=pg_get_functiondef(f.oid);
  if position('__rv_revision' in definition)=0 then
   if position('return g;' in definition)=0 then raise exception 'Save method % is incompatible',f.proname; end if;
   changed:=replace(definition,'return g;', $replacement$return jsonb_set(g,'{__rv_revision}',to_jsonb((select rv_revision from public.garages where id=p_garage)),true);$replacement$);
   execute changed;
  end if;
  n:=n+1;
 end loop;
 if n<>7 then raise exception 'Expected seven save methods, found %',n; end if;
end $$;
commit;
