-- OAuth test credentials and one-time challenges are never exposed to browser roles.
create table public.vento_mp_sandbox_challenges (
  admin_id uuid primary key references public.profiles(id) on delete cascade,
  state_hash text not null unique check (state_hash ~ '^[A-Za-z0-9_-]{43}$'),
  browser_hash text not null check (browser_hash ~ '^[A-Za-z0-9_-]{43}$'),
  verifier_cipher text not null check (length(verifier_cipher) between 40 and 256),
  expires_at timestamptz not null
);
create table public.vento_mp_sandbox_credential (
  collector_id text primary key check (collector_id ~ '^[1-9][0-9]{0,18}$'),
  access_cipher text not null check (length(access_cipher) between 40 and 2000),
  expires_at timestamptz not null,
  authorized_by uuid references public.profiles(id) on delete set null,
  authorized_at timestamptz not null default clock_timestamp()
);
alter table public.vento_mp_sandbox_challenges enable row level security;
alter table public.vento_mp_sandbox_credential enable row level security;
revoke all on public.vento_mp_sandbox_challenges,public.vento_mp_sandbox_credential from public,anon,authenticated;
-- The GitHub PostgreSQL fixture has no Supabase service role.
do $$
begin
  if exists (select 1 from pg_roles where rolname='service_role') then
    grant select,insert,update,delete on public.vento_mp_sandbox_challenges to service_role;
    grant select,insert,update on public.vento_mp_sandbox_credential to service_role;
  end if;
end $$;
