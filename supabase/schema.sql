-- Ledger schema. Run this once in the Supabase SQL Editor
-- (dashboard -> SQL Editor -> New query -> paste -> Run).

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  type text not null default 'expense' check (type in ('income', 'expense')),
  icon text,
  color text,
  budget numeric(12, 2) check (budget is null or budget > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

-- The ledger: both money out ('expense') and money in ('income').
-- Amounts are always positive; `type` carries the direction.
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null default 'expense' check (type in ('income', 'expense')),
  amount numeric(12, 2) not null check (amount > 0),
  description text not null,
  category text not null,
  date date not null,
  payment_method text check (payment_method in ('cash', 'card', 'digital', 'other')),
  bank text,
  notes text,
  -- Set on entries added from a bank statement: the batch they came in with,
  -- and the bank's transaction, so the same one is never added twice
  import_id uuid,
  import_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Subscriptions are tracked separately from the ledger. They do NOT auto-post
-- transactions; the app offers a manual "log this payment" action instead.
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  amount numeric(12, 2) not null check (amount > 0),
  cadence text not null check (cadence in ('monthly', 'yearly')),
  billing_day int not null check (billing_day between 1 and 31),
  billing_month int check (billing_month between 1 and 12),
  payment_method text check (payment_method in ('cash', 'card', 'digital', 'other')),
  bank text,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transactions_user_date_idx on public.transactions (user_id, date desc);
create index transactions_user_type_idx on public.transactions (user_id, type);
-- Not partial on purpose: nulls never conflict, and upsert needs a plain index
create unique index transactions_user_import_ref_idx on public.transactions (user_id, import_ref);
create index transactions_user_import_idx on public.transactions (user_id, import_id);
create index categories_user_idx on public.categories (user_id);
create index subscriptions_user_idx on public.subscriptions (user_id);

-- Row Level Security: each user can only touch their own rows
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.subscriptions enable row level security;

create policy "own categories" on public.categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own transactions" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own subscriptions" on public.subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Keep updated_at fresh on every update
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();
