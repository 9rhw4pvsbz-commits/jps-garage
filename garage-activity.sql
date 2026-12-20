begin;
create table if not exists public.redline_garage_activity (
 id bigint generated always as identity primary key,
 garage_id uuid not null references public.garages(id) on delete cascade,
 actor_id uuid not null,
 happened_at timestamptz not null default now(),
 description text not null
);
alter table public.redline_garage_activity enable row level security;
revoke all on public.redline_garage_activity from public, anon, authenticated;
create index if not exists redline_garage_activity_lookup on public.redline_garage_activity (garage_id,happened_at desc,id desc);
create or replace function private.redline_record_activity() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); before_cars jsonb; after_cars jsonb; before_records jsonb; after_records jsonb; x jsonb; previous jsonb; car jsonb; label text; message text;
begin
 if actor is null or new.data is not distinct from old.data then return new; end if;
 before_cars:=coalesce(old.data->'cars','[]'::jsonb); after_cars:=coalesce(new.data->'cars','[]'::jsonb);
 before_records:=coalesce(old.data->'records','[]'::jsonb); after_records:=coalesce(new.data->'records','[]'::jsonb);
 if jsonb_typeof(before_cars)<>'array' or jsonb_typeof(after_cars)<>'array' or jsonb_typeof(before_records)<>'array' or jsonb_typeof(after_records)<>'array' then return new; end if;
 for x in select value from jsonb_array_elements(after_records) loop
  select value into previous from jsonb_array_elements(before_records) where value->>'id'=x->>'id' limit 1;
  if previous is null or previous is distinct from x then
   select value into car from jsonb_array_elements(after_cars) where value->>'id'=x->>'vehicle' limit 1;
   label:=trim(concat_ws(' ',car->>'year',car->>'make',car->>'model'));
   message:=case when previous is null then 'Service added' else 'Service updated' end||case when label<>'' then ' · '||left(label,120) else '' end;
   insert into public.redline_garage_activity(garage_id,actor_id,description) values(new.id,actor,message);
  end if;
 end loop;
 for x in select value from jsonb_array_elements(before_records) loop
  if not exists(select 1 from jsonb_array_elements(after_records) y where y->>'id'=x->>'id') then
   select value into car from jsonb_array_elements(before_cars) where value->>'id'=x->>'vehicle' limit 1;
   label:=trim(concat_ws(' ',car->>'year',car->>'make',car->>'model'));
   insert into public.redline_garage_activity(garage_id,actor_id,description) values(new.id,actor,'Service removed'||case when label<>'' then ' · '||left(label,120) else '' end);
  end if;
 end loop;
 for x in select value from jsonb_array_elements(after_cars) loop
  select value into previous from jsonb_array_elements(before_cars) where value->>'id'=x->>'id' limit 1;
  label:=trim(concat_ws(' ',x->>'year',x->>'make',x->>'model'));
  if previous is null then message:='Vehicle added';
  elsif previous->>'mileage' is distinct from x->>'mileage' then message:='Mileage updated';
  elsif (previous-'photo'-'gallery') is distinct from (x-'photo'-'gallery') then message:='Vehicle details updated';
  else message:=null; end if;
  if message is not null then insert into public.redline_garage_activity(garage_id,actor_id,description) values(new.id,actor,message||case when label<>'' then ' · '||left(label,120) else '' end); end if;
 end loop;
 for x in select value from jsonb_array_elements(before_cars) loop
  if not exists(select 1 from jsonb_array_elements(after_cars) y where y->>'id'=x->>'id') then
   label:=trim(concat_ws(' ',x->>'year',x->>'make',x->>'model'));
   insert into public.redline_garage_activity(garage_id,actor_id,description) values(new.id,actor,'Vehicle removed'||case when label<>'' then ' · '||left(label,120) else '' end);
  end if;
 end loop;
 return new;
exception when others then raise warning 'Garage activity was not recorded: %',sqlerrm; return new;
end $$;
revoke all on function private.redline_record_activity() from public,anon,authenticated;
drop trigger if exists redline_record_activity on public.garages;
create trigger redline_record_activity after update of data on public.garages for each row execute function private.redline_record_activity();
create or replace function public.redline_recent_activity(p_garage uuid) returns table(happened_at timestamptz,description text,actor text)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists (select 1 from public.garages g where g.id=p_garage and (g.owner_id=auth.uid() or exists(select 1 from public.garage_members m where m.garage_id=g.id and m.user_id=auth.uid()))) then raise exception 'Garage not found or access denied'; end if;
 return query select a.happened_at,a.description,coalesce(u.email::text,'Former member') from public.redline_garage_activity a left join auth.users u on u.id=a.actor_id where a.garage_id=p_garage order by a.happened_at desc,a.id desc limit 100;
end $$;
revoke all on function public.redline_recent_activity(uuid) from public,anon;
grant execute on function public.redline_recent_activity(uuid) to authenticated;
commit;
