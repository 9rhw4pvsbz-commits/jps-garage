do $setup$
declare src text; a text:=$a$current_setting('redline.service_edit',true) in ('1','2','3','4','5','6','7','8')$a$; b text:=$b$current_setting('redline.service_edit',true) in ('1','2','3','4','5','6','7','8','9')$b$; x text:=$a$when current_setting('redline.service_edit',true)='8' then 'Garage record updated' else$a$; y text:=$b$when current_setting('redline.service_edit',true)='8' then 'Garage record updated' when current_setting('redline.service_edit',true)='9' then 'Vehicle updated' else$b$;
begin select pg_get_functiondef('private.redline_record_activity()'::regprocedure) into src;if position(b in src)=0 then if position(a in src)=0 or position(x in src)=0 then raise exception 'Activity function is incompatible';end if;execute replace(replace(src,a,b),x,y);end if;end $setup$;
create or replace function public.redline_save_vehicle_fast(p_garage uuid,p_action text,p_vehicle text,p_item jsonb,p_changes jsonb,p_expected jsonb,p_order jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; cars jsonb; car jsonb; idx integer; k text; v jsonb; had boolean; rev bigint; changed boolean:=false; ids jsonb; ordered jsonb; n integer; distinct_n integer;
begin
 if auth.uid() is null then raise exception 'Please sign in first';end if;
 if p_action not in ('add','patch','delete','reorder') then raise exception 'Unsupported action';end if;
 select data,rv_revision into g,rev from public.garages where id=p_garage for update;if not found then raise exception 'Garage not found or access denied';end if;
 cars:=coalesce(g->'cars','[]'::jsonb);
 if p_action in ('add','patch','delete') then
  if coalesce(p_vehicle,'')='' then raise exception 'Vehicle ID is required';end if;
  select value,ordinality::integer-1 into car,idx from jsonb_array_elements(cars) with ordinality where value->>'id'=p_vehicle limit 1;
 end if;
 if p_action='add' then
  if jsonb_typeof(p_item)<>'object' or p_item->>'id' is distinct from p_vehicle then raise exception 'Invalid vehicle';end if;
  if idx is null then cars:=cars||jsonb_build_array(p_item);changed:=true;elsif car is distinct from p_item then raise exception 'This vehicle already exists and has changed. Reopen the garage.';end if;
 elsif p_action='patch' then
  if idx is null then raise exception 'Vehicle no longer exists';end if;if jsonb_typeof(p_changes)<>'object' then raise exception 'Invalid changes';end if;
  for k,v in select key,value from jsonb_each(p_changes) loop
   if k not in ('year','make','model','engine','vin','mileage','nickname','fuelType','oilType','oilFilter','fuelFilter','airFilter','cabinAirFilter','drainSocket','tireSize','batteryGroup','wiperSizes','coolantType','sparkPlugs','brakePads','oilCapacity','frontTirePressure','rearTirePressure','lugTorque','coolantCapacity','oilInterval','tireInterval','brakeInterval','fluidInterval','airFilterInterval','photo','gallery','maintenanceNote') then raise exception 'Unsupported vehicle field';end if;
   if jsonb_typeof(v)<>'object' or jsonb_typeof(v->'had')<>'boolean' or not (v?'value') then raise exception 'Invalid vehicle change';end if;had:=(v->>'had')::boolean;
   if not (case when had then (car?k and car->k is not distinct from v->'old') else not (car?k) end) and not (car?k and car->k is not distinct from v->'value') then raise exception 'Vehicle details changed on another device. Reopen the vehicle before editing.';end if;
   if not (car?k) or car->k is distinct from v->'value' then car:=jsonb_set(car,array[k],v->'value',true);changed:=true;end if;
  end loop;if changed then cars:=jsonb_set(cars,array[idx::text],car,false);end if;
 elsif p_action='delete' then
  if idx is not null then cars:=cars-idx;select coalesce(jsonb_agg(value order by ordinality),'[]'::jsonb) into ordered from jsonb_array_elements(coalesce(g->'records','[]'::jsonb)) with ordinality where value->>'vehicle' is distinct from p_vehicle;g:=jsonb_set(g,'{records}',ordered,true);changed:=true;end if;
 else
  if jsonb_typeof(p_expected)<>'array' or jsonb_typeof(p_order)<>'array' then raise exception 'Invalid vehicle order';end if;
  select coalesce(jsonb_agg(value->>'id' order by ordinality),'[]'::jsonb) into ids from jsonb_array_elements(cars) with ordinality;
  if ids is distinct from p_expected and ids is distinct from p_order then raise exception 'Vehicle order changed on another device. Reopen your garage.';end if;
  select count(*),count(distinct value) into n,distinct_n from jsonb_array_elements_text(p_order);if n<>distinct_n or n<>jsonb_array_length(ids) or exists(select 1 from jsonb_array_elements_text(p_order) x where not exists(select 1 from jsonb_array_elements(cars) c where c->>'id'=x.value)) then raise exception 'Vehicle list changed. Reopen your garage.';end if;
  if ids is distinct from p_order then select coalesce(jsonb_agg(c.value order by x.ordinality),'[]'::jsonb) into cars from jsonb_array_elements_text(p_order) with ordinality x join lateral (select value from jsonb_array_elements(cars) where value->>'id'=x.value limit 1) c on true;changed:=true;end if;
 end if;
 if changed then g:=jsonb_set(g,'{cars}',cars,true);perform set_config('redline.service_edit','9',true);perform set_config('redline.service_label','',true);update public.garages set data=g where id=p_garage returning rv_revision into rev;if not found then raise exception 'Garage could not be updated';end if;perform set_config('redline.service_edit','',true);end if;
 return jsonb_build_object('action',p_action,'vehicle',p_vehicle,'revision',rev);
end $$;
revoke all on function public.redline_save_vehicle_fast(uuid,text,text,jsonb,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.redline_save_vehicle_fast(uuid,text,text,jsonb,jsonb,jsonb,jsonb) to authenticated;
