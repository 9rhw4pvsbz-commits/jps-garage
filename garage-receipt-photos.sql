-- New photos only. Existing receipts in garage records are never migrated.
-- Run in a transaction after the fast service functions are installed.
create table public.redline_receipt_photos (
  garage_id uuid not null references public.garages(id) on delete cascade,
  id uuid not null,
  data text not null check (data ~ '^data:image/[A-Za-z0-9.+-]+;base64,' and length(data) <= 200000),
  created_at timestamptz not null default now(),
  primary key (garage_id,id)
);
alter table public.redline_receipt_photos enable row level security;
revoke all on public.redline_receipt_photos from public,anon,authenticated;
grant select,insert on public.redline_receipt_photos to authenticated;
create policy "Members can read receipt photos" on public.redline_receipt_photos for select to authenticated
  using (exists(select 1 from public.garages g where g.id=garage_id));
create policy "Members can add receipt photos" on public.redline_receipt_photos for insert to authenticated
  with check (exists(select 1 from public.garages g where g.id=garage_id));

create or replace function public.redline_store_service_photo(p_garage uuid,p_photo_id uuid,p_photo text,p_item jsonb,p_expected jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare stored text;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if p_photo_id is null or p_item->>'receipt' is distinct from ('rv-photo:'||p_photo_id::text) then raise exception 'Invalid receipt reference';end if;
  if p_photo is null or p_photo !~ '^data:image/[A-Za-z0-9.+-]+;base64,' or length(p_photo)>200000 then raise exception 'Invalid receipt photo';end if;
  insert into public.redline_receipt_photos(garage_id,id,data) values(p_garage,p_photo_id,p_photo) on conflict (garage_id,id) do nothing;
  select data into stored from public.redline_receipt_photos where garage_id=p_garage and id=p_photo_id;
  if stored is distinct from p_photo then raise exception 'This receipt photo changed. Choose the photo again.';end if;
  if p_expected is null then return public.redline_save_service_fast(p_garage,p_item);end if;
  return public.redline_edit_service_fast(p_garage,p_item,p_expected);
end $$;
revoke all on function public.redline_store_service_photo(uuid,uuid,text,jsonb,jsonb) from public,anon;
grant execute on function public.redline_store_service_photo(uuid,uuid,text,jsonb,jsonb) to authenticated;
