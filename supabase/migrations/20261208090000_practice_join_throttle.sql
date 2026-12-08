-- Failed roster-name attempts counted by practice-join to throttle name guessing (hashed IP, kept 24h).
create table practice_join_failures (
  id         uuid primary key default gen_random_uuid(),
  client_key text not null,
  created_at timestamptz not null default now()
);

create index practice_join_failures_created_at_idx on practice_join_failures (created_at);
create index practice_join_failures_client_idx on practice_join_failures (client_key, created_at);

-- Deny-all for anon/authenticated (no policy); only service_role inside the Edge Function reads or writes.
alter table practice_join_failures enable row level security;
grant select, insert, delete on practice_join_failures to service_role;
