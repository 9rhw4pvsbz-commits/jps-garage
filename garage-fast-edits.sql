begin;
create or replace function public.redline_edit_service(p_garage uuid,p_record jsonb,p_expected jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; cars jsonb; records jsonb; current_record jsonb; record_index integer; vehicle_index integer; miles numeric;
begin
 if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
 if jsonb_typeof(p_record)<>'object' or jsonb_typeof(p_expected)<>'object' or coalesce(p_record->>'id','')='' or p_record->>'id' is distinct from p_expected->>'id' or p_record->>'vehicle' is distinct from p_expected->>'vehicle' then raise exception 'Invalid service record'; end if;
 select data into g from public.garages where id=p_garage for update;
 if not found then raise exception 'Garage not found or access denied'; end if;
 records:=coalesce(g->'records','[]'::jsonb); cars:=coalesce(g->'cars','[]'::jsonb);
 select value,ordinality::integer-1 into current_record,record_index from jsonb_array_elements(records) with ordinality where value->>'id'=p_record->>'id' limit 1;
 if record_index is null then raise exception 'This service record no longer exists'; end if;
 if current_record is distinct from p_expected and current_record is distinct from p_record then raise exception 'This service changed on another device. Reopen it before editing.'; end if;
 records:=jsonb_set(records,array[record_index::text],p_record,false);
 select ordinality::integer-1 into vehicle_index from jsonb_array_elements(cars) with ordinality where value->>'id'=p_record->>'vehicle' limit 1;
 if vehicle_index is null then raise exception 'Vehicle no longer exists'; end if;
 if coalesce(p_record->>'mileage','') ~ '^[0-9]+$' then miles:=(p_record->>'mileage')::numeric;
  if miles>(case when coalesce(cars->vehicle_index->>'mileage','') ~ '^[0-9]+$' then (cars->vehicle_index->>'mileage')::numeric else -1 end) then cars:=jsonb_set(cars,array[vehicle_index::text,'mileage'],to_jsonb(p_record->>'mileage'),true); end if;
 end if;
 g:=jsonb_set(jsonb_set(g,'{cars}',cars,true),'{records}',records,true);
 update public.garages set data=g where id=p_garage returning data into g;
 if not found then raise exception 'Garage could not be updated'; end if;
 return g;
end $$;
create or replace function public.redline_save_upgrade(p_garage uuid,p_vehicle text,p_upgrade jsonb,p_expected jsonb,p_delete boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; cars jsonb; car jsonb; upgrades jsonb; existing jsonb; vehicle_index integer; upgrade_index integer;
begin
 if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
 if jsonb_typeof(p_upgrade)<>'object' or coalesce(p_upgrade->>'id','')='' then raise exception 'Invalid upgrade'; end if;
 if p_expected is not null and (jsonb_typeof(p_expected)<>'object' or p_upgrade->>'id' is distinct from p_expected->>'id') then raise exception 'Invalid original upgrade'; end if;
 if p_delete and p_expected is null then raise exception 'Original upgrade is required'; end if;
 select data into g from public.garages where id=p_garage for update;
 if not found then raise exception 'Garage not found or access denied'; end if;
 cars:=coalesce(g->'cars','[]'::jsonb);
 select value,ordinality::integer-1 into car,vehicle_index from jsonb_array_elements(cars) with ordinality where value->>'id'=p_vehicle limit 1;
 if vehicle_index is null then raise exception 'Vehicle no longer exists'; end if;
 upgrades:=coalesce(car->'upgrades','[]'::jsonb);
 select value,ordinality::integer-1 into existing,upgrade_index from jsonb_array_elements(upgrades) with ordinality where value->>'id'=p_upgrade->>'id' limit 1;
 if p_delete then
  if existing is not null and existing is distinct from p_expected then raise exception 'This upgrade changed on another device. Reopen it before deleting.'; end if;
  if upgrade_index is not null then upgrades:=upgrades-upgrade_index; end if;
 elsif existing is null then
  if p_expected is not null then raise exception 'This upgrade no longer exists'; end if;
  upgrades:=upgrades||jsonb_build_array(p_upgrade);
 else
  if existing is distinct from p_expected and existing is distinct from p_upgrade then raise exception 'This upgrade changed on another device. Reopen it before editing.'; end if;
  upgrades:=jsonb_set(upgrades,array[upgrade_index::text],p_upgrade,false);
 end if;
 car:=jsonb_set(car,'{upgrades}',upgrades,true);cars:=jsonb_set(cars,array[vehicle_index::text],car,false);g:=jsonb_set(g,'{cars}',cars,true);
 update public.garages set data=g where id=p_garage returning data into g;
 if not found then raise exception 'Garage could not be updated'; end if;
 return g;
end $$;
revoke all on function public.redline_edit_service(uuid,jsonb,jsonb),public.redline_save_upgrade(uuid,text,jsonb,jsonb,boolean) from public,anon;
grant execute on function public.redline_edit_service(uuid,jsonb,jsonb),public.redline_save_upgrade(uuid,text,jsonb,jsonb,boolean) to authenticated;
commit;
