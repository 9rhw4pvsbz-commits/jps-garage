-- Apply after garage-fast-note.sql. Existing garage data is not migrated.
do $setup$
declare src text; old_condition text:=$old$current_setting('redline.service_edit',true) in ('1','2','3')$old$; new_condition text:=$new$current_setting('redline.service_edit',true) in ('1','2','3','4','5','6')$new$; old_label text:=$old$(case when current_setting('redline.service_edit',true)='2' then 'Service added' when current_setting('redline.service_edit',true)='3' then 'Vehicle note updated' else 'Service updated' end)$old$; new_label text:=$new$(case when current_setting('redline.service_edit',true)='2' then 'Service added' when current_setting('redline.service_edit',true)='3' then 'Vehicle note updated' when current_setting('redline.service_edit',true)='4' then 'Upgrade added' when current_setting('redline.service_edit',true)='5' then 'Upgrade updated' when current_setting('redline.service_edit',true)='6' then 'Upgrade deleted' else 'Service updated' end)$new$;
begin
 select pg_get_functiondef('private.redline_record_activity()'::regprocedure) into src;
 if position(new_condition in src)=0 then
  if position(old_condition in src)=0 or position(old_label in src)=0 then raise exception 'Activity function is incompatible';end if;
  execute replace(replace(src,old_condition,new_condition),old_label,new_label);
 end if;
end $setup$;
create or replace function public.redline_save_upgrade_fast(p_garage uuid,p_vehicle text,p_upgrade jsonb,p_expected jsonb,p_delete boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; car jsonb; upgrades jsonb; existing jsonb; vehicle_index integer; upgrade_index integer; rev bigint; changed boolean:=false; activity text;
begin
 if auth.uid() is null then raise exception 'Please sign in first';end if;
 if coalesce(p_vehicle,'')='' or jsonb_typeof(p_upgrade)<>'object' or coalesce(p_upgrade->>'id','')='' or p_delete is null then raise exception 'Invalid upgrade';end if;
 if p_expected is not null and (jsonb_typeof(p_expected)<>'object' or p_upgrade->>'id' is distinct from p_expected->>'id') then raise exception 'Invalid original upgrade';end if;
 if p_delete and p_expected is null then raise exception 'Original upgrade is required';end if;
 select data,rv_revision into g,rev from public.garages where id=p_garage for update;if not found then raise exception 'Garage not found or access denied';end if;
 select value,ordinality::integer-1 into car,vehicle_index from jsonb_array_elements(coalesce(g->'cars','[]'::jsonb)) with ordinality where value->>'id'=p_vehicle limit 1;
 if vehicle_index is null then raise exception 'Vehicle no longer exists';end if;
 upgrades:=coalesce(car->'upgrades','[]'::jsonb);
 select value,ordinality::integer-1 into existing,upgrade_index from jsonb_array_elements(upgrades) with ordinality where value->>'id'=p_upgrade->>'id' limit 1;
 if p_delete then
  if existing is not null and existing is distinct from p_expected then raise exception 'This upgrade changed on another device. Reopen it before deleting.';end if;
  if upgrade_index is not null then upgrades:=upgrades-upgrade_index;changed:=true;activity:='6';end if;
 elsif existing is null then
  if p_expected is not null then raise exception 'This upgrade no longer exists';end if;
  upgrades:=upgrades||jsonb_build_array(p_upgrade);changed:=true;activity:='4';
 else
  if existing is distinct from p_expected and existing is distinct from p_upgrade then raise exception 'This upgrade changed on another device. Reopen it before editing.';end if;
  if existing is distinct from p_upgrade then upgrades:=jsonb_set(upgrades,array[upgrade_index::text],p_upgrade,false);changed:=true;activity:='5';end if;
 end if;
 if changed then
  g:=jsonb_set(g,array['cars',vehicle_index::text,'upgrades'],upgrades,true);
  perform set_config('redline.service_edit',activity,true);perform set_config('redline.service_label',trim(concat_ws(' ',car->>'year',car->>'make',car->>'model')),true);
  update public.garages set data=g where id=p_garage returning rv_revision into rev;if not found then raise exception 'Garage could not be updated';end if;perform set_config('redline.service_edit','',true);
 end if;
 return jsonb_build_object('vehicle',p_vehicle,'upgrade',p_upgrade,'deleted',p_delete,'revision',rev);
end $$;
revoke all on function public.redline_save_upgrade_fast(uuid,text,jsonb,jsonb,boolean) from public,anon;
grant execute on function public.redline_save_upgrade_fast(uuid,text,jsonb,jsonb,boolean) to authenticated;
