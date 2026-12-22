begin;
-- Fast service edits record a concise event without rescanning every attachment.
do $setup$
declare src text; marker text:=' if actor is null or new.data is not distinct from old.data then return new; end if;'; replacement text:=$new$ if actor is not null and current_setting('redline.service_edit',true)='1' then
  insert into public.redline_garage_activity(garage_id,actor_id,description) values(new.id,actor,'Service updated'||case when coalesce(current_setting('redline.service_label',true),'')<>'' then ' · '||left(current_setting('redline.service_label',true),120) else '' end);
  return new;
 end if;
 if actor is null or new.data is not distinct from old.data then return new; end if;$new$;
begin
 select pg_get_functiondef('private.redline_record_activity()'::regprocedure) into src;
 if position('redline.service_edit' in src)=0 then
  if position(marker in src)=0 then raise exception 'Activity function is incompatible';end if;
  execute replace(src,marker,replacement);
 end if;
end $setup$;
create or replace function public.redline_edit_service_fast(p_garage uuid,p_record jsonb,p_expected jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; cars jsonb; current_record jsonb; car jsonb; record_index integer; vehicle_index integer; miles numeric; rev bigint;
begin
 if auth.uid() is null then raise exception 'Please sign in first'; end if;
 if jsonb_typeof(p_record)<>'object' or jsonb_typeof(p_expected)<>'object' or coalesce(p_record->>'id','')='' or p_record->>'id' is distinct from p_expected->>'id' or p_record->>'vehicle' is distinct from p_expected->>'vehicle' then raise exception 'Invalid service record'; end if;
 select data into g from public.garages where id=p_garage for update;if not found then raise exception 'Garage not found or access denied';end if;
 select value,ordinality::integer-1 into current_record,record_index from jsonb_array_elements(coalesce(g->'records','[]'::jsonb)) with ordinality where value->>'id'=p_record->>'id' limit 1;
 if record_index is null then raise exception 'This service record no longer exists';end if;
 if current_record is distinct from p_expected and current_record is distinct from p_record then raise exception 'This service changed on another device. Reopen it before editing.';end if;
 cars:=coalesce(g->'cars','[]'::jsonb);
 select value,ordinality::integer-1 into car,vehicle_index from jsonb_array_elements(cars) with ordinality where value->>'id'=p_record->>'vehicle' limit 1;
 if vehicle_index is null then raise exception 'Vehicle no longer exists';end if;
 g:=jsonb_set(g,array['records',record_index::text],p_record,false);
 if coalesce(p_record->>'mileage','') ~ '^[0-9]+$' then miles:=(p_record->>'mileage')::numeric;if miles>(case when coalesce(car->>'mileage','') ~ '^[0-9]+$' then (car->>'mileage')::numeric else -1 end) then g:=jsonb_set(g,array['cars',vehicle_index::text,'mileage'],to_jsonb(p_record->>'mileage'),true);car:=jsonb_set(car,'{mileage}',to_jsonb(p_record->>'mileage'),true);end if;end if;
 perform set_config('redline.service_edit','1',true);perform set_config('redline.service_label',trim(concat_ws(' ',car->>'year',car->>'make',car->>'model')),true);
 update public.garages set data=g where id=p_garage returning rv_revision into rev;if not found then raise exception 'Garage could not be updated';end if;perform set_config('redline.service_edit','',true);
 return jsonb_build_object('record',p_record-'receipt','receipt_present',p_record ? 'receipt','mileage',car->'mileage','revision',rev);
end $$;
revoke all on function public.redline_edit_service_fast(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.redline_edit_service_fast(uuid,jsonb,jsonb) to authenticated;
commit;
