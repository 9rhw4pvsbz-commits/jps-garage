-- Apply after garage-fast-service-edit.sql. Existing records and receipts stay untouched.
do $setup$
declare src text; old_condition text:=$old$current_setting('redline.service_edit',true)='1'$old$; new_condition text:=$new$current_setting('redline.service_edit',true) in ('1','2')$new$; old_label text:=$old$'Service updated'||case$old$; new_label text:=$new$(case when current_setting('redline.service_edit',true)='2' then 'Service added' else 'Service updated' end)||case$new$;
begin
 select pg_get_functiondef('private.redline_record_activity()'::regprocedure) into src;
 if position(new_condition in src)=0 then if position(old_condition in src)=0 or position(old_label in src)=0 then raise exception 'Activity function is incompatible';end if;src:=replace(replace(src,old_condition,new_condition),old_label,new_label);execute src;end if;
end $setup$;
create or replace function public.redline_save_service_fast(p_garage uuid,p_item jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; records jsonb; car jsonb; existing jsonb; vehicle_index integer; miles numeric; rev bigint;
begin
 if auth.uid() is null then raise exception 'Please sign in first';end if;
 if jsonb_typeof(p_item)<>'object' or coalesce(p_item->>'id','')='' or coalesce(p_item->>'vehicle','')='' then raise exception 'Invalid service record';end if;
 select data,rv_revision into g,rev from public.garages where id=p_garage for update;if not found then raise exception 'Garage not found or access denied';end if;
 records:=coalesce(g->'records','[]'::jsonb);select value into existing from jsonb_array_elements(records) where value->>'id'=p_item->>'id' limit 1;
 select value,ordinality::integer-1 into car,vehicle_index from jsonb_array_elements(coalesce(g->'cars','[]'::jsonb)) with ordinality where value->>'id'=p_item->>'vehicle' limit 1;
 if vehicle_index is null then raise exception 'Vehicle no longer exists';end if;
 if existing is not null and existing is distinct from p_item then raise exception 'A different service already has this ID';end if;
 if existing is null then
  g:=jsonb_set(g,'{records}',records||jsonb_build_array(p_item),true);
  if coalesce(p_item->>'mileage','') ~ '^[0-9]+$' then miles:=(p_item->>'mileage')::numeric;if miles>(case when coalesce(car->>'mileage','') ~ '^[0-9]+$' then (car->>'mileage')::numeric else -1 end) then g:=jsonb_set(g,array['cars',vehicle_index::text,'mileage'],to_jsonb(p_item->>'mileage'),true);car:=jsonb_set(car,'{mileage}',to_jsonb(p_item->>'mileage'),true);end if;end if;
  perform set_config('redline.service_edit','2',true);perform set_config('redline.service_label',trim(concat_ws(' ',car->>'year',car->>'make',car->>'model')),true);
  update public.garages set data=g where id=p_garage returning rv_revision into rev;if not found then raise exception 'Garage could not be updated';end if;perform set_config('redline.service_edit','',true);
 end if;
 return jsonb_build_object('record',p_item-'receipt','receipt_present',p_item ? 'receipt','mileage',car->'mileage','revision',rev);
end $$;
revoke all on function public.redline_save_service_fast(uuid,jsonb) from public,anon;
grant execute on function public.redline_save_service_fast(uuid,jsonb) to authenticated;
