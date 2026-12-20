begin;
create or replace function public.redline_patch_car(p_garage uuid,p_vehicle text,p_changes jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; cars jsonb; car jsonb; idx integer; k text; v jsonb; had boolean;
begin
 if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
 if p_changes is null or jsonb_typeof(p_changes)<>'object' then raise exception 'Invalid changes'; end if;
 select data into g from public.garages where id=p_garage for update;
 if not found then raise exception 'Garage not found or access denied'; end if;
 cars:=coalesce(g->'cars','[]'::jsonb);
 select value,ordinality::integer-1 into car,idx from jsonb_array_elements(cars) with ordinality where value->>'id'=p_vehicle limit 1;
 if idx is null then raise exception 'Vehicle no longer exists'; end if;
 for k,v in select key,value from jsonb_each(p_changes) loop
  if k not in ('year','make','model','engine','vin','mileage','nickname','fuelType','oilType','oilFilter','fuelFilter','airFilter','cabinAirFilter','drainSocket','tireSize','batteryGroup','wiperSizes','coolantType','sparkPlugs','brakePads','oilCapacity','frontTirePressure','rearTirePressure','lugTorque','coolantCapacity','oilInterval','tireInterval','brakeInterval','fluidInterval','airFilterInterval','photo','gallery','maintenanceNote') then raise exception 'Unsupported vehicle field'; end if;
  if jsonb_typeof(v)<>'object' or jsonb_typeof(v->'had')<>'boolean' or not (v?'value') then raise exception 'Invalid vehicle change'; end if;
  had:=(v->>'had')::boolean;
  if not (case when had then (car?k and car->k is not distinct from v->'old') else not (car?k) end) and not (car?k and car->k is not distinct from v->'value') then raise exception 'Vehicle details changed on another device. Reopen the vehicle before editing.'; end if;
  car:=jsonb_set(car,array[k],v->'value',true);
 end loop;
 cars:=jsonb_set(cars,array[idx::text],car,false);g:=jsonb_set(g,'{cars}',cars,true);
 update public.garages set data=g where id=p_garage returning data into g;
 if not found then raise exception 'Garage could not be updated'; end if; return g;
end $$;
create or replace function public.redline_delete_vehicle(p_garage uuid,p_vehicle text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; cars jsonb; records jsonb;
begin
 if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
 if coalesce(p_vehicle,'')='' then raise exception 'Vehicle ID is required'; end if;
 select data into g from public.garages where id=p_garage for update;
 if not found then raise exception 'Garage not found or access denied'; end if;
 select coalesce(jsonb_agg(value order by ordinality),'[]'::jsonb) into cars from jsonb_array_elements(coalesce(g->'cars','[]'::jsonb)) with ordinality where value->>'id' is distinct from p_vehicle;
 select coalesce(jsonb_agg(value order by ordinality),'[]'::jsonb) into records from jsonb_array_elements(coalesce(g->'records','[]'::jsonb)) with ordinality where value->>'vehicle' is distinct from p_vehicle;
 g:=jsonb_set(jsonb_set(g,'{cars}',cars,true),'{records}',records,true);
 update public.garages set data=g where id=p_garage returning data into g;
 if not found then raise exception 'Garage could not be updated'; end if; return g;
end $$;
create or replace function public.redline_reorder_cars(p_garage uuid,p_expected jsonb,p_order jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; cars jsonb; ids jsonb; reordered jsonb; n integer; distinct_n integer;
begin
 if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
 if jsonb_typeof(p_expected)<>'array' or jsonb_typeof(p_order)<>'array' then raise exception 'Invalid vehicle order'; end if;
 select data into g from public.garages where id=p_garage for update;
 if not found then raise exception 'Garage not found or access denied'; end if;
 cars:=coalesce(g->'cars','[]'::jsonb);
 select coalesce(jsonb_agg(value->>'id' order by ordinality),'[]'::jsonb) into ids from jsonb_array_elements(cars) with ordinality;
 if ids is distinct from p_expected and ids is distinct from p_order then raise exception 'Vehicle order changed on another device. Reopen your garage and try again.'; end if;
 select count(*),count(distinct value) into n,distinct_n from jsonb_array_elements_text(p_order);
 if n<>distinct_n or n<>jsonb_array_length(ids) or exists(select 1 from jsonb_array_elements_text(p_order) x where not exists(select 1 from jsonb_array_elements(cars) c where c->>'id'=x.value)) then raise exception 'Vehicle list changed. Reopen your garage and try again.'; end if;
 select coalesce(jsonb_agg(c.value order by x.ordinality),'[]'::jsonb) into reordered from jsonb_array_elements_text(p_order) with ordinality x join lateral (select value from jsonb_array_elements(cars) where value->>'id'=x.value limit 1) c on true;
 g:=jsonb_set(g,'{cars}',reordered,true);update public.garages set data=g where id=p_garage returning data into g;
 if not found then raise exception 'Garage could not be updated'; end if; return g;
end $$;
revoke all on function public.redline_patch_car(uuid,text,jsonb),public.redline_delete_vehicle(uuid,text),public.redline_reorder_cars(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.redline_patch_car(uuid,text,jsonb),public.redline_delete_vehicle(uuid,text),public.redline_reorder_cars(uuid,jsonb,jsonb) to authenticated;
commit;
