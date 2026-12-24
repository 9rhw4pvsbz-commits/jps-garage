begin;
-- Additive storage only; do not migrate any existing garage data with this script.
create table if not exists public.redline_garage_assets (
 garage_id uuid not null references public.garages(id) on delete cascade,
 id uuid not null,
 body text not null check (body ~* '^data:(image/[a-z0-9.+-]+|application/pdf);base64,'),
 created_at timestamptz not null default now(),
 primary key (garage_id,id)
);
alter table public.redline_garage_assets enable row level security;
revoke all on public.redline_garage_assets from public,anon,authenticated;
grant select,insert on public.redline_garage_assets to authenticated;
create policy "Members can read garage assets" on public.redline_garage_assets for select to authenticated
 using (exists(select 1 from public.garages g where g.id=garage_id));
create policy "Members can add garage assets" on public.redline_garage_assets for insert to authenticated
 with check (exists(select 1 from public.garages g where g.id=garage_id));
create or replace function public.redline_put_garage_asset(p_garage uuid,p_id uuid,p_body text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare saved text;
begin
 if auth.uid() is null then raise exception 'Please sign in first';end if;
 if p_garage is null or p_id is null or p_body is null or p_body !~* '^data:(image/[a-z0-9.+-]+|application/pdf);base64,' then raise exception 'Invalid photo or receipt';end if;
 insert into public.redline_garage_assets(garage_id,id,body) values(p_garage,p_id,p_body) on conflict(garage_id,id) do nothing;
 select body into saved from public.redline_garage_assets where garage_id=p_garage and id=p_id;
 if saved is distinct from p_body then raise exception 'Photo ID already belongs to another file';end if;
 return p_id;
end $$;
revoke all on function public.redline_put_garage_asset(uuid,uuid,text) from public,anon;
grant execute on function public.redline_put_garage_asset(uuid,uuid,text) to authenticated;

-- Staged protection and migration. Do not run on the live project until all client paths are tested.
alter table public.garages add column if not exists rv_asset_format boolean not null default false;
create table if not exists public.redline_garage_migration_snapshots (
 garage_id uuid primary key references public.garages(id) on delete cascade,
 original_data jsonb not null,
 source_revision bigint not null,
 created_at timestamptz not null default now()
);
alter table public.redline_garage_migration_snapshots enable row level security;
revoke all on public.redline_garage_migration_snapshots from public,anon,authenticated;
grant select,insert on public.redline_garage_migration_snapshots to authenticated;
create policy "Owners can read migration snapshots" on public.redline_garage_migration_snapshots for select to authenticated using (exists(select 1 from public.garages g where g.id=garage_id and g.owner_id=auth.uid()));
create policy "Owners can add migration snapshots" on public.redline_garage_migration_snapshots for insert to authenticated with check (exists(select 1 from public.garages g where g.id=garage_id and g.owner_id=auth.uid()));
create or replace function public.redline_expand_garage_assets(p_garage uuid,v jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare kind text:=jsonb_typeof(v); s text; content text; outv jsonb;
begin
 if kind='string' then s:=v#>>'{}';if s like 'rv-asset:%' then if s !~ '^rv-asset:[0-9a-fA-F-]{36}$' then raise exception 'Invalid photo reference';end if;select body into content from public.redline_garage_assets where garage_id=p_garage and id=substring(s from 10)::uuid;if content is null then raise exception 'A photo or receipt is missing';end if;return to_jsonb(content);end if;return v;
 elsif kind='array' then select coalesce(jsonb_agg(public.redline_expand_garage_assets(p_garage,value) order by ordinality),'[]'::jsonb) into outv from jsonb_array_elements(v) with ordinality;return outv;
 elsif kind='object' then select coalesce(jsonb_object_agg(key,public.redline_expand_garage_assets(p_garage,value)),'{}'::jsonb) into outv from jsonb_each(v);return outv;end if;return v;
end $$;
revoke all on function public.redline_expand_garage_assets(uuid,jsonb) from public,anon;
grant execute on function public.redline_expand_garage_assets(uuid,jsonb) to authenticated;
create or replace function private.redline_guard_asset_format() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.rv_asset_format and (new.data is distinct from old.data or new.rv_asset_format is distinct from old.rv_asset_format) and coalesce(current_setting('redline.asset_client',true),'')<>'1' then raise exception 'Please close and reopen the app before saving. Your changes were not saved.';end if;
 if not old.rv_asset_format and new.rv_asset_format and coalesce(current_setting('redline.asset_migration',true),'')<>'1' then raise exception 'This garage needs a verified migration';end if;
 return new;
end $$;
revoke all on function private.redline_guard_asset_format() from public,anon,authenticated;
create trigger redline_guard_asset_format before insert or update on public.garages for each row execute function private.redline_guard_asset_format();
create or replace function public.redline_migrate_garage_assets(p_garage uuid,p_compact jsonb,p_revision bigint) returns bigint language plpgsql security invoker set search_path='' as $$
declare g jsonb; owner uuid; rev bigint; migrated boolean; expanded jsonb;
begin
 if auth.uid() is null then raise exception 'Please sign in first';end if;
 select data,owner_id,rv_revision,rv_asset_format into g,owner,rev,migrated from public.garages where id=p_garage for update;
 if not found or owner is distinct from auth.uid() then raise exception 'Only the garage owner can migrate it';end if;
 if migrated then raise exception 'This garage is already migrated';end if;
 if rev is distinct from p_revision then raise exception 'The garage changed. Refresh and prepare the migration again';end if;
 if jsonb_typeof(p_compact)<>'object' then raise exception 'Invalid garage data';end if;
 expanded:=public.redline_expand_garage_assets(p_garage,p_compact);if expanded is distinct from g then raise exception 'Photos or records do not match the original garage';end if;
 insert into public.redline_garage_migration_snapshots(garage_id,original_data,source_revision) values(p_garage,g,rev);
 perform set_config('redline.asset_migration','1',true);perform set_config('redline.asset_client','1',true);perform set_config('redline.service_edit','9',true);perform set_config('redline.service_label','',true);
 update public.garages set data=p_compact,rv_asset_format=true where id=p_garage returning rv_revision into rev;
 if not found then raise exception 'Garage migration failed';end if;
 perform set_config('redline.asset_migration','',true);perform set_config('redline.asset_client','',true);perform set_config('redline.service_edit','',true);return rev;
end $$;
revoke all on function public.redline_migrate_garage_assets(uuid,jsonb,bigint) from public,anon;
grant execute on function public.redline_migrate_garage_assets(uuid,jsonb,bigint) to authenticated;

-- Staged gateway and validation. Not installed on the live app.
create or replace function public.redline_validate_garage_assets(p_garage uuid,v jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare kind text:=jsonb_typeof(v); s text; child jsonb;
begin
 if kind='string' then s:=v#>>'{}';
  if s like 'rv-asset:%' then
   if s !~ '^rv-asset:[0-9a-fA-F-]{36}$' or not exists(select 1 from public.redline_garage_assets where garage_id=p_garage and id=substring(s from 10)::uuid) then raise exception 'A photo or receipt is missing. Nothing was saved.';end if;
  elsif s ~* '^data:(image/[a-z0-9.+-]+|application/pdf);base64,' then raise exception 'A photo was not prepared for saving. Please reopen the app.';end if;
 elsif kind='array' then for child in select value from jsonb_array_elements(v) loop perform public.redline_validate_garage_assets(p_garage,child);end loop;
 elsif kind='object' then for child in select value from jsonb_each(v) loop perform public.redline_validate_garage_assets(p_garage,child);end loop;end if;
end $$;
revoke all on function public.redline_validate_garage_assets(uuid,jsonb) from public,anon;
grant execute on function public.redline_validate_garage_assets(uuid,jsonb) to authenticated;
create or replace function private.redline_guard_asset_format() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then if new.rv_asset_format then perform public.redline_validate_garage_assets(new.id,new.data);end if;return new;end if;
 if old.rv_asset_format and not new.rv_asset_format then raise exception 'The garage storage format cannot be changed this way.';end if;
 if old.rv_asset_format and new.data is distinct from old.data and coalesce(current_setting('redline.asset_client',true),'')<>'1' then raise exception 'Please close and reopen the app before saving. Your changes were not saved.';end if;
 if not old.rv_asset_format and new.rv_asset_format and coalesce(current_setting('redline.asset_migration',true),'')<>'1' then raise exception 'This garage needs a verified migration';end if;
 if new.rv_asset_format and new.data is distinct from old.data then perform public.redline_validate_garage_assets(new.id,new.data);end if;
 return new;
end $$;
create or replace function public.redline_asset_gateway(p_garage uuid,p_name text,p_args jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare answer jsonb;
begin
 if auth.uid() is null then raise exception 'Please sign in first';end if;
 if jsonb_typeof(p_args)<>'object' then raise exception 'Invalid save request';end if;
 perform set_config('redline.asset_client','1',true);
 case p_name
  when 'redline_save_service_fast' then answer:=public.redline_save_service_fast(p_garage,p_args->'p_item');
  when 'redline_edit_service_fast' then answer:=public.redline_edit_service_fast(p_garage,p_args->'p_record',p_args->'p_expected');
  when 'redline_store_service_photo' then answer:=public.redline_store_service_photo(p_garage,(p_args->>'p_photo_id')::uuid,p_args->>'p_photo',p_args->'p_item',nullif(p_args->'p_expected','null'::jsonb));
  when 'redline_save_note_fast' then answer:=public.redline_save_note_fast(p_garage,p_args->>'p_vehicle',p_args->'p_change');
  when 'redline_save_mileage_fast' then answer:=public.redline_save_mileage_fast(p_garage,p_args->>'p_vehicle',p_args->'p_change');
  when 'redline_save_upgrade_fast' then answer:=public.redline_save_upgrade_fast(p_garage,p_args->>'p_vehicle',p_args->'p_upgrade',nullif(p_args->'p_expected','null'::jsonb),(p_args->>'p_delete')::boolean);
  when 'redline_save_list_item_fast' then answer:=public.redline_save_list_item_fast(p_garage,p_args->>'p_list',p_args->>'p_vehicle',p_args->'p_item',nullif(p_args->'p_expected','null'::jsonb),(p_args->>'p_delete')::boolean);
  when 'redline_save_vehicle_fast' then answer:=public.redline_save_vehicle_fast(p_garage,p_args->>'p_action',p_args->>'p_vehicle',nullif(p_args->'p_item','null'::jsonb),nullif(p_args->'p_changes','null'::jsonb),nullif(p_args->'p_expected','null'::jsonb),nullif(p_args->'p_order','null'::jsonb));
  else raise exception 'Unsupported save request';
 end case;
 perform set_config('redline.asset_client','',true);return answer;
end $$;
revoke all on function public.redline_asset_gateway(uuid,text,jsonb) from public,anon;
grant execute on function public.redline_asset_gateway(uuid,text,jsonb) to authenticated;

-- Staged full-backup restore for migrated garages. Must be tested before deployment.
create or replace function public.redline_restore_compact(p_garage uuid,p_data jsonb,p_revision bigint) returns jsonb language plpgsql security invoker set search_path='' as $$
declare rev bigint;
begin
 if auth.uid() is null then raise exception 'Please sign in first';end if;
 if jsonb_typeof(p_data)<>'object' or jsonb_typeof(p_data->'cars')<>'array' or jsonb_typeof(p_data->'records')<>'array' then raise exception 'Invalid backup';end if;
 select rv_revision into rev from public.garages where id=p_garage for update;if not found then raise exception 'Garage not found or access denied';end if;
 if rev is distinct from p_revision then raise exception 'The garage changed. Refresh and review the backup again.';end if;
 perform set_config('redline.asset_client','1',true);perform set_config('redline.service_edit','8',true);perform set_config('redline.service_label','',true);
 update public.garages set data=p_data where id=p_garage returning rv_revision into rev;if not found then raise exception 'Could not restore the garage';end if;
 perform set_config('redline.asset_client','',true);perform set_config('redline.service_edit','',true);return jsonb_build_object('revision',rev);
end $$;
revoke all on function public.redline_restore_compact(uuid,jsonb,bigint) from public,anon;
grant execute on function public.redline_restore_compact(uuid,jsonb,bigint) to authenticated;

revoke truncate, references, trigger on public.garages, public.garage_members, public.garage_records from anon, authenticated;
commit;
