-- Run after 20261107_trading_history.sql. Schema only; no personal data.
-- Stores Zerodha and Dhan side by side. Every existing row becomes Zerodha.
-- Safe to rerun. Deploy the matching backend right after running it: the
-- previous backend's upserts name conflict keys that no longer exist.
begin;

-- Connections: one row per owner and broker.
alter table public.trading_connections
  add column if not exists broker text not null default 'zerodha',
  add column if not exists token_expires_at timestamptz,
  add column if not exists history_synced_at timestamptz,
  add column if not exists history_synced_through date;
alter table public.trading_connections drop constraint if exists trading_connections_broker_check;
alter table public.trading_connections
  add constraint trading_connections_broker_check check (broker in ('zerodha', 'dhan'));
-- CASCADE drops the single-column foreign keys that pointed at this key.
alter table public.trading_connections drop constraint if exists trading_connections_pkey cascade;
alter table public.trading_connections add primary key (owner_email, broker);

-- Daily account snapshots.
alter table public.trading_days add column if not exists broker text not null default 'zerodha';
alter table public.trading_days drop constraint if exists trading_days_pkey cascade;
alter table public.trading_days add primary key (owner_email, broker, date);
alter table public.trading_days drop constraint if exists trading_days_connection_fkey;
alter table public.trading_days add constraint trading_days_connection_fkey
  foreign key (owner_email, broker) references public.trading_connections(owner_email, broker);

-- Fills. Exchange trade IDs repeat across days, and are kept apart per broker.
alter table public.trading_trades add column if not exists broker text not null default 'zerodha';
alter table public.trading_trades drop constraint if exists trading_trades_pkey cascade;
alter table public.trading_trades add primary key (owner_email, broker, exchange, trade_date, trade_id);
alter table public.trading_trades drop constraint if exists trading_trades_connection_fkey;
alter table public.trading_trades add constraint trading_trades_connection_fkey
  foreign key (owner_email, broker) references public.trading_connections(owner_email, broker);

-- Console report imports are Zerodha's; the column keeps the model uniform.
alter table public.trading_imports add column if not exists broker text not null default 'zerodha';
alter table public.trading_imports drop constraint if exists trading_imports_connection_fkey;
alter table public.trading_imports add constraint trading_imports_connection_fkey
  foreign key (owner_email, broker) references public.trading_connections(owner_email, broker);

-- Ledger. Dhan's ledger arrives through the API, so it has no import file.
alter table public.trading_ledger add column if not exists broker text not null default 'zerodha';
alter table public.trading_ledger alter column import_hash drop not null;
alter table public.trading_ledger drop constraint if exists trading_ledger_pkey cascade;
alter table public.trading_ledger add primary key (owner_email, broker, entry_id);
alter table public.trading_ledger drop constraint if exists trading_ledger_connection_fkey;
alter table public.trading_ledger add constraint trading_ledger_connection_fkey
  foreign key (owner_email, broker) references public.trading_connections(owner_email, broker);

-- The Console importer, now writing the broker explicitly.
create or replace function public.import_trading_report(p_owner text, p_report jsonb)
returns jsonb language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare
  n_trades integer := 0;
  n_ledger integer := 0;
  v_broker text := coalesce(p_report->>'broker', 'zerodha');
begin
  if v_broker <> 'zerodha' then
    raise exception 'Console reports can only be imported for Zerodha.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('trading-import:' || p_owner, 0));
  if exists(select 1 from trading_imports
            where owner_email = p_owner and file_hash = p_report->>'file_hash') then
    return jsonb_build_object('already_imported',true,'new_trades',0,'new_ledger_entries',0);
  end if;

  -- A repeated fill may have different broker/exchange order IDs, but its
  -- instrument, side, units, and price must agree before it is deduplicated.
  if exists (
    select 1 from jsonb_to_recordset(p_report->'trades') as x(
      trade_id text,exchange text,symbol text,side text,quantity integer,price numeric,traded_at timestamptz)
    join trading_trades t on t.owner_email=p_owner and t.broker=v_broker and t.exchange=x.exchange
      and t.trade_id=x.trade_id and t.trade_date=(x.traded_at at time zone 'Asia/Kolkata')::date
    where t.symbol<>x.symbol or t.side<>x.side or t.quantity<>x.quantity or t.price<>x.price
  ) then
    raise exception 'Import conflicts with an existing trade. No records were changed.';
  end if;

  insert into trading_connections(owner_email,broker) values (p_owner,v_broker) on conflict do nothing;
  insert into trading_imports(owner_email,broker,file_hash,kind,row_count,date_from,date_to,opening_balance,closing_balance)
  values (p_owner,v_broker,p_report->>'file_hash',p_report->>'kind',(p_report->>'row_count')::integer,
    (p_report->>'date_from')::date,(p_report->>'date_to')::date,
    (p_report->>'opening_balance')::numeric,(p_report->>'closing_balance')::numeric);

  insert into trading_trades(owner_email,broker,trade_id,order_id,exchange,symbol,side,quantity,price,traded_at,segment,source)
  select p_owner,v_broker,x.trade_id,x.order_id,x.exchange,x.symbol,x.side,x.quantity,x.price,x.traded_at,x.segment,'console'
  from jsonb_to_recordset(p_report->'trades') as x(
    trade_id text,order_id text,exchange text,symbol text,side text,quantity integer,
    price numeric,traded_at timestamptz,segment text)
  on conflict (owner_email,broker,exchange,trade_date,trade_id) do nothing;
  get diagnostics n_trades = row_count;

  insert into trading_ledger(owner_email,broker,entry_id,posting_date,particulars,cost_center,voucher_type,
    category,debit,credit,balance,source_sequence,import_hash)
  select p_owner,v_broker,x.entry_id,x.posting_date,x.particulars,x.cost_center,x.voucher_type,
    x.category,x.debit,x.credit,x.balance,x.source_sequence,p_report->>'file_hash'
  from jsonb_to_recordset(p_report->'ledger') as x(
    entry_id text,posting_date date,particulars text,cost_center text,voucher_type text,
    category text,debit numeric,credit numeric,balance numeric,source_sequence integer)
  on conflict (owner_email,broker,entry_id) do nothing;
  get diagnostics n_ledger = row_count;

  return jsonb_build_object('already_imported',false,'new_trades',n_trades,'new_ledger_entries',n_ledger);
end;
$$;
revoke all on function public.import_trading_report(text,jsonb) from public, anon, authenticated;
grant execute on function public.import_trading_report(text,jsonb) to service_role;

notify pgrst, 'reload schema';

commit;
