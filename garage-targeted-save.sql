-- Save individual changes without uploading the whole garage. Existing row
-- security remains in force: this function runs with the caller's privileges.
begin;
create or replace function public.redline_save_item(p_garage uuid, p_action text, p_item jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  g jsonb; cars jsonb; records jsonb;
  item_id text; vehicle_id text; idx integer; existing jsonb; miles numeric;
begin
  if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
  if jsonb_typeof(p_item) <> 'object' then raise exception 'Invalid change'; end if;
  select data into g from public.garages where id=p_garage for update;
  if not found then raise exception 'Garage not found or access denied'; end if;
  cars := coalesce(g->'cars','[]'::jsonb);
  records := coalesce(g->'records','[]'::jsonb);
  if jsonb_typeof(cars) <> 'array' or jsonb_typeof(records) <> 'array' then raise exception 'Garage data is invalid'; end if;
  item_id := nullif(p_item->>'id','');
  if item_id is null then raise exception 'An item ID is required'; end if;
  if p_action = 'add_vehicle' then
    select value into existing from jsonb_array_elements(cars) where value->>'id'=item_id limit 1;
    if existing is null then cars := cars || jsonb_build_array(p_item);
    elsif existing is distinct from p_item then raise exception 'A different vehicle already has this ID'; end if;
  elsif p_action = 'mileage' then
    if coalesce(p_item->>'mileage','') !~ '^[0-9]+$' then raise exception 'Enter a valid mileage'; end if;
    select ordinality::integer-1 into idx from jsonb_array_elements(cars) with ordinality where value->>'id'=item_id limit 1;
    if idx is null then raise exception 'Vehicle no longer exists'; end if;
    cars := jsonb_set(cars, array[idx::text,'mileage'], to_jsonb(p_item->>'mileage'), true);
  elsif p_action = 'service' then
    vehicle_id := nullif(p_item->>'vehicle','');
    select ordinality::integer-1 into idx from jsonb_array_elements(cars) with ordinality where value->>'id'=vehicle_id limit 1;
    if idx is null then raise exception 'Vehicle no longer exists'; end if;
    select value into existing from jsonb_array_elements(records) where value->>'id'=item_id limit 1;
    if existing is null then records := records || jsonb_build_array(p_item);
    elsif existing is distinct from p_item then raise exception 'A different service already has this ID'; end if;
    if coalesce(p_item->>'mileage','') ~ '^[0-9]+$' then
      miles := (p_item->>'mileage')::numeric;
      if miles > (case when coalesce(cars->idx->>'mileage','') ~ '^[0-9]+$' then (cars->idx->>'mileage')::numeric else -1 end) then
        cars := jsonb_set(cars, array[idx::text,'mileage'], to_jsonb(p_item->>'mileage'), true);
      end if;
    end if;
  else raise exception 'Unsupported change'; end if;
  g := jsonb_set(jsonb_set(g,'{cars}',cars,true),'{records}',records,true);
  update public.garages set data=g where id=p_garage returning data into g;
  if not found then raise exception 'Garage could not be updated'; end if;
  return g;
end $$;
revoke all on function public.redline_save_item(uuid,text,jsonb) from public, anon;
grant execute on function public.redline_save_item(uuid,text,jsonb) to authenticated;
commit;
