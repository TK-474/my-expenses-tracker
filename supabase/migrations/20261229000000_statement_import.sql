-- Bank statement import.
-- import_id groups the entries added together, so one import can be undone.
-- import_ref identifies the bank's own transaction, so it is only added once.
alter table public.transactions
  add column import_id uuid,
  add column import_ref text;

-- Not a partial index on purpose: nulls never conflict, and upsert
-- (on conflict) can only target a plain unique index.
create unique index transactions_user_import_ref_idx
  on public.transactions (user_id, import_ref);
create index transactions_user_import_idx
  on public.transactions (user_id, import_id);
