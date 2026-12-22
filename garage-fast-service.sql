begin;
-- Keep existing row security and idempotency; only return the saved record.
create or replace function public.redline_save_service_compact(p_garage uuid,p_item jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; record jsonb; car jsonb;
begin
 g:=public.redline_save_item(p_garage,'service',p_item);
 select value into record from jsonb_array_elements(g->'records') where value->>'id'=p_item->>'id' limit 1;
 select value into car from jsonb_array_elements(g->'cars') where value->>'id'=p_item->>'vehicle' limit 1;
 if record is null or car is null then raise exception 'Service save could not be confirmed'; end if;
 return jsonb_build_object('record',record,'mileage',car->'mileage','revision',g->'__rv_revision');
end $$;
revoke all on function public.redline_save_service_compact(uuid,jsonb) from public,anon;
grant execute on function public.redline_save_service_compact(uuid,jsonb) to authenticated;
commit;
