do $setup$
declare src text; a text:=$a$current_setting('redline.service_edit',true) in ('1','2','3','4','5','6','7')$a$; b text:=$b$current_setting('redline.service_edit',true) in ('1','2','3','4','5','6','7','8')$b$; x text:=$a$when current_setting('redline.service_edit',true)='7' then 'Mileage updated' else$a$; y text:=$b$when current_setting('redline.service_edit',true)='7' then 'Mileage updated' when current_setting('redline.service_edit',true)='8' then 'Garage record updated' else$b$;
begin select pg_get_functiondef('private.redline_record_activity()'::regprocedure) into src;if position(b in src)=0 then if position(a in src)=0 or position(x in src)=0 then raise exception 'Activity function is incompatible';end if;execute replace(replace(src,a,b),x,y);end if;end $setup$;
create or replace function public.redline_save_list_item_fast(p_garage uuid,p_list text,p_vehicle text,p_item jsonb,p_expected jsonb,p_delete boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; cars jsonb; car jsonb; items jsonb; existing jsonb; vehicle_index integer; item_index integer; miles numeric; rev bigint; changed boolean:=false;
begin
 if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
 if p_list not in ('records','invoices','replacementParts','fuelEntries','mileageLog') then raise exception 'Unsupported list'; end if;
 if p_item is null or jsonb_typeof(p_item)<>'object' or coalesce(p_item->>'id','')='' then raise exception 'Invalid item'; end if;
 if p_expected is not null and (jsonb_typeof(p_expected)<>'object' or p_item->>'id' is distinct from p_expected->>'id') then raise exception 'Invalid original item'; end if;
 if p_delete and p_expected is null then raise exception 'Original item is required'; end if;
 select data,rv_revision into g,rev from public.garages where id=p_garage for update;
 if not found then raise exception 'Garage not found or access denied'; end if;
 cars:=coalesce(g->'cars','[]'::jsonb);
 if p_list in ('records','invoices') then items:=coalesce(nullif(g->p_list,'null'::jsonb),'[]'::jsonb);
 else
  select value,ordinality::integer-1 into car,vehicle_index from jsonb_array_elements(cars) with ordinality where value->>'id'=p_vehicle limit 1;
  if vehicle_index is null then raise exception 'Vehicle no longer exists'; end if;
  items:=coalesce(nullif(car->p_list,'null'::jsonb),'[]'::jsonb);
 end if;
 if jsonb_typeof(items)<>'array' then raise exception 'Invalid saved list'; end if;
 select value,ordinality::integer-1 into existing,item_index from jsonb_array_elements(items) with ordinality where value->>'id'=p_item->>'id' limit 1;
 if p_delete then
  if existing is not null and existing is distinct from p_expected then raise exception 'This item changed on another device. Reopen it before deleting.'; end if;
  if item_index is not null then items:=items-item_index;changed:=true; end if;
 elsif existing is null then
  if p_expected is not null then raise exception 'This item no longer exists'; end if;
  items:=items||jsonb_build_array(p_item);changed:=true;
 else
  if existing is distinct from p_expected and existing is distinct from p_item then raise exception 'This item changed on another device. Reopen it before editing.'; end if;
  if existing is distinct from p_item then items:=jsonb_set(items,array[item_index::text],p_item,false);changed:=true;end if;
 end if;
 if changed then
 if p_list in ('records','invoices') then
  g:=jsonb_set(g,array[p_list],items,true);
  if p_list='invoices' and not p_delete and jsonb_typeof(p_item->'laborRatePreference')='number' then g:=jsonb_set(g,'{laborRate}',p_item->'laborRatePreference',true); end if;
 else
  car:=jsonb_set(car,array[p_list],items,true);
  if not p_delete and coalesce(p_item->>'mileage','') ~ '^[0-9]+$' then miles:=(p_item->>'mileage')::numeric;
   if miles>(case when coalesce(car->>'mileage','') ~ '^[0-9]+$' then (car->>'mileage')::numeric else -1 end) then car:=jsonb_set(car,'{mileage}',to_jsonb(p_item->>'mileage'),true); end if;
  end if;
  cars:=jsonb_set(cars,array[vehicle_index::text],car,false);g:=jsonb_set(g,'{cars}',cars,true);
 end if;
 perform set_config('redline.service_edit','8',true);perform set_config('redline.service_label','',true);
 update public.garages set data=g where id=p_garage returning rv_revision into rev;
 if not found then raise exception 'Garage could not be updated'; end if;perform set_config('redline.service_edit','',true);end if;
 return jsonb_build_object('list',p_list,'vehicle',p_vehicle,'item_id',p_item->>'id','deleted',p_delete,'mileage',car->'mileage','laborRate',g->'laborRate','revision',rev);
end $$;
revoke all on function public.redline_save_list_item_fast(uuid,text,text,jsonb,jsonb,boolean) from public,anon;
grant execute on function public.redline_save_list_item_fast(uuid,text,text,jsonb,jsonb,boolean) to authenticated;