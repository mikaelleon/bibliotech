-- Downloads for the "Continue as guest" visitor on Android. There is no account, so the app sends a
-- device id (hashed by the web server before it gets here) and the limit follows the device:
-- the guest tier limit from quota_limits, in a monthly window that starts at the device's first download.
--
-- Only the service role touches this table. Clients cannot read or write it.

create table public.guest_downloads (
  device_hash text not null check (char_length(device_hash) = 64),
  book_id uuid not null references public.books (id) on delete cascade,
  first_downloaded_at timestamptz not null default now(),
  last_downloaded_at timestamptz not null default now(),
  times_downloaded int not null default 1 check (times_downloaded >= 1),
  primary key (device_hash, book_id)
);

create index guest_downloads_device_first_idx on public.guest_downloads (device_hash, first_downloaded_at);

alter table public.guest_downloads enable row level security;
revoke all on table public.guest_downloads from public, anon, authenticated;

create function public.request_guest_download(p_device text, p_book uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
set timezone = 'UTC'
as $$
declare
  v_limit int;
  v_anchor timestamptz;
  v_start timestamptz;
  v_end timestamptz;
  v_used int;
begin
  if p_device is null or char_length(p_device) <> 64 then
    return jsonb_build_object('status', 'not_found');
  end if;
  if not exists (select 1 from public.books b where b.id = p_book and b.file_path is not null) then
    return jsonb_build_object('status', 'not_available');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('request_guest_download:' || p_device, 0));

  select l.max_books into v_limit from public.quota_limits l where l.tier = 'guest';
  v_limit := coalesce(v_limit, 5);

  select min(g.first_downloaded_at) into v_anchor from public.guest_downloads g where g.device_hash = p_device;
  if v_anchor is null then
    v_start := now();
    v_end := now() + interval '1 month';
  else
    select q.period_start, q.period_end into v_start, v_end from public.quota_period(v_anchor, now()) q;
  end if;

  select count(*) into v_used
  from public.guest_downloads g
  where g.device_hash = p_device and g.first_downloaded_at >= v_start;

  -- A book this device already has again costs nothing.
  if exists (select 1 from public.guest_downloads g where g.device_hash = p_device and g.book_id = p_book) then
    update public.guest_downloads
    set last_downloaded_at = now(), times_downloaded = times_downloaded + 1
    where device_hash = p_device and book_id = p_book;
    return jsonb_build_object('status', 'repeat_ok', 'used', v_used, 'limit', v_limit, 'resetsAt', v_end);
  end if;

  if v_used >= v_limit then
    return jsonb_build_object('status', 'quota_exceeded', 'used', v_used, 'limit', v_limit, 'resetsAt', v_end);
  end if;

  insert into public.guest_downloads (device_hash, book_id) values (p_device, p_book);
  return jsonb_build_object('status', 'ok', 'used', v_used + 1, 'limit', v_limit, 'resetsAt', v_end);
end;
$$;

revoke all on function public.request_guest_download(text, uuid) from public, anon, authenticated;
grant execute on function public.request_guest_download(text, uuid) to service_role;

-- What a device has used so far, for showing "N of 5" before it downloads anything.
create function public.guest_download_status(p_device text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set timezone = 'UTC'
as $$
declare
  v_limit int;
  v_anchor timestamptz;
  v_start timestamptz;
  v_end timestamptz;
  v_used int := 0;
begin
  select l.max_books into v_limit from public.quota_limits l where l.tier = 'guest';
  v_limit := coalesce(v_limit, 5);
  if p_device is null or char_length(p_device) <> 64 then
    return jsonb_build_object('used', 0, 'limit', v_limit, 'resetsAt', null);
  end if;
  select min(g.first_downloaded_at) into v_anchor from public.guest_downloads g where g.device_hash = p_device;
  if v_anchor is null then
    return jsonb_build_object('used', 0, 'limit', v_limit, 'resetsAt', null);
  end if;
  select q.period_start, q.period_end into v_start, v_end from public.quota_period(v_anchor, now()) q;
  select count(*) into v_used from public.guest_downloads g where g.device_hash = p_device and g.first_downloaded_at >= v_start;
  return jsonb_build_object('used', v_used, 'limit', v_limit, 'resetsAt', v_end);
end;
$$;

revoke all on function public.guest_download_status(text) from public, anon, authenticated;
grant execute on function public.guest_download_status(text) to service_role;
