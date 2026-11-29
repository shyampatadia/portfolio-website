-- Run after 20261129_multi_broker.sql. Schema only; no personal data.
-- Stores the charges Dhan itemizes on every fill, and re-reads Dhan history.
begin;

alter table public.trading_trades
  add column if not exists charges numeric(24,6),
  add column if not exists charges_detail jsonb;

-- Dhan's trade history repeats one placeholder exchange trade ID for every
-- fill, so earlier syncs collapsed fills together. Fills are now identified by
-- order and fill number. Clear the Dhan copies and let the next sync backfill
-- them again. Only data that Dhan serves again is removed; rerunning is safe.
delete from public.trading_trades where broker = 'dhan';
update public.trading_connections
  set history_synced_at = null, history_synced_through = null, synced_at = null
  where broker = 'dhan';

notify pgrst, 'reload schema';

commit;
