-- Apply after the fast service activity optimization. Does not change existing garage data.
do $setup$
declare src text; old_condition text:=$old$current_setting('redline.service_edit',true) in ('1','2','3','4','5','6')$old$; new_condition text:=$new$current_setting('redline.service_edit',true) in ('1','2','3','4','5','6','7')$new$; old_label text:=$old$(case when current_setting('redline.service_edit',true)='2' then 'Service added' when current_setting('redline.service_edit',true)='3' then 'Vehicle note updated' when current_setting('redline.service_edit',true)='4' then 'Upgrade added' when current_setting('redline.service_edit',true)='5' then 'Upgrade updated' when current_setting('redline.service_edit',true)='6' then 'Upgrade deleted' else 'Service updated' end)$old$; new_label text:=$new$(case when current_setting('redline.service_edit',true)='2' then 'Service added' when current_setting('redline.service_edit',true)='3' then 'Vehicle note updated' when current_setting('redline.service_edit',true)='4' then 'Upgrade added' when current_setting('redline.service_edit',true)='5' then 'Upgrade updated' when current_setting('redline.service_edit',true)='6' then 'Upgrade deleted' when current_setting('redline.service_edit',true)='7' then 'Mileage updated' else 'Service updated' end)$new$;
begin
 select pg_get_functiondef('private.redline_record_activity()'::regprocedure) into src;
 if position(new_condition in src)=0 then
  if position(old_condition in src)=0 or position(old_label in src)=0 then raise exception 'Activity function is incompatible';end if;
  execute replace(replace(src,old_condition,new_condition),old_label,new_label);
 end if;
end $setup$;
create or replace function public.redline_save_mileage_fast(p_garage uuid,p_vehicle text,p_change jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; car jsonb; idx integer; rev bigint; had boolean; current_mileage jsonb;
begin
 if auth.uid() is null then raise exception 'Please sign in first';end if;
 if coalesce(p_vehicle,'')='' or jsonb_typeof(p_change)<>'object' or jsonb_typeof(p_change->'had')<>'boolean' or jsonb_typeof(p_change->'value')<>'string' or coalesce(p_change->>'value','') !~ '^[0-9]+$' then raise exception 'Invalid mileage change';end if;
 select data,rv_revision into g,rev from public.garages where id=p_garage for update;if not found then raise exception 'Garage not found or access denied';end if;
 select value,ordinality::integer-1 into car,idx from jsonb_array_elements(coalesce(g->'cars','[]'::jsonb)) with ordinality where value->>'id'=p_vehicle limit 1;
 if idx is null then raise exception 'Vehicle no longer exists';end if;
 had:=(p_change->>'had')::boolean;current_mileage:=car->'mileage';
 if not (case when had then (car?'mileage' and current_mileage is not distinct from p_change->'old') else not (car?'mileage') end) and not (car?'mileage' and current_mileage is not distinct from p_change->'value') then raise exception 'This mileage changed on another device. Reopen the vehicle before editing.';end if;
 if current_mileage is distinct from p_change->'value' or not (car?'mileage') then
  g:=jsonb_set(g,array['cars',idx::text,'mileage'],p_change->'value',true);
  perform set_config('redline.service_edit','7',true);perform set_config('redline.service_label',trim(concat_ws(' ',car->>'year',car->>'make',car->>'model')),true);
  update public.garages set data=g where id=p_garage returning rv_revision into rev;if not found then raise exception 'Garage could not be updated';end if;perform set_config('redline.service_edit','',true);
 end if;
 return jsonb_build_object('vehicle',p_vehicle,'mileage',p_change->'value','revision',rev);
end $$;
revoke all on function public.redline_save_mileage_fast(uuid,text,jsonb) from public,anon;
grant execute on function public.redline_save_mileage_fast(uuid,text,jsonb) to authenticated;
