-- LOGOS Clinic: per-clinic usage wallets (AI and WhatsApp), measured in LOGOS Units.
--
-- * Each clinic has one wallet per kind ('ai', 'whatsapp'): a monthly included
--   balance plus purchased "lots" (each with its own optional expiry).
-- * Usage goes reserve -> settle (charge actual, return the rest) or release.
--   Units are taken from the balance at reservation time, so the balance can
--   never be overspent; CHECK constraints keep every balance >= 0.
-- * Every function locks the wallet row first: operations on one wallet run one
--   at a time, whichever server or device calls them.
-- * Every change writes an append-only ledger row. Ledger and admin audit rows
--   cannot be updated or deleted.
-- * Purchases stay 'pending' until the LOGOS owner confirms payment (with a
--   reason); only then are units credited.
-- * Server only: RLS on with no policies, no grants to anon/authenticated.
--
-- Safe to run more than once. Adds new objects only; touches no existing table.

-- ---------------------------------------------------------------- tables

create table if not exists public.logos_wallet_policies (
  clinic_id         text primary key,            -- '*' = default for all clinics
  consumption_order text not null default 'included_first'
                    check (consumption_order in ('included_first', 'purchased_first')),
  rollover_included boolean not null default false,
  reservation_ttl_seconds integer not null default 900 check (reservation_ttl_seconds between 30 and 86400),
  updated_at        timestamptz not null default now(),
  updated_by        text
);
insert into public.logos_wallet_policies (clinic_id) values ('*') on conflict (clinic_id) do nothing;

create table if not exists public.logos_wallets (
  clinic_id          text   not null,
  kind               text   not null check (kind in ('ai', 'whatsapp')),
  included_balance   bigint not null default 0 check (included_balance >= 0),
  included_allowance bigint not null default 0 check (included_allowance >= 0),
  period_start       timestamptz,
  period_end         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  primary key (clinic_id, kind)
);

create table if not exists public.logos_credit_packages (
  id                 text primary key,
  kind               text    not null check (kind in ('ai', 'whatsapp')),
  name_ar            text    not null,
  name_en            text    not null,
  units              bigint  not null check (units > 0),
  price_iqd          bigint  not null check (price_iqd > 0),
  validity_days      integer check (validity_days is null or validity_days > 0),
  -- Internal only (never sent to clinics): estimated fulfilment cost and target margin.
  estimated_cost_iqd bigint  not null default 0 check (estimated_cost_iqd >= 0),
  target_margin_pct  numeric(5, 2) check (target_margin_pct is null or target_margin_pct between 0 and 100),
  active             boolean not null default true,
  sort_order         integer not null default 0,
  updated_at         timestamptz not null default now(),
  updated_by         text
);

create table if not exists public.logos_credit_purchases (
  id                 uuid primary key default gen_random_uuid(),
  clinic_id          text   not null,
  package_id         text   not null references public.logos_credit_packages (id),
  kind               text   not null check (kind in ('ai', 'whatsapp')),
  units              bigint not null check (units > 0),
  price_iqd          bigint not null check (price_iqd > 0),
  estimated_cost_iqd bigint not null default 0,
  validity_days      integer,
  status             text   not null default 'pending'
                     check (status in ('pending', 'confirmed', 'rejected', 'reversed')),
  idempotency_key    text   not null,
  requested_by       text   not null,
  payment_method     text,
  payment_reference  text,
  decided_by         text,
  decision_reason    text,
  payment_fee_iqd    bigint not null default 0 check (payment_fee_iqd >= 0),
  receipt_number     bigint,
  created_at         timestamptz not null default now(),
  decided_at         timestamptz,
  unique (clinic_id, idempotency_key)
);
create sequence if not exists public.logos_receipt_number_seq start 1000;

create table if not exists public.logos_credit_lots (
  id               uuid primary key default gen_random_uuid(),
  clinic_id        text   not null,
  kind             text   not null check (kind in ('ai', 'whatsapp')),
  source           text   not null check (source in ('purchase', 'manual')),
  purchase_id      uuid references public.logos_credit_purchases (id),
  units_initial    bigint not null check (units_initial > 0),
  units_remaining  bigint not null check (units_remaining >= 0),
  expires_at       timestamptz,
  idempotency_key  text,
  created_by       text   not null,
  created_at       timestamptz not null default now(),
  reversed_at      timestamptz,
  check (units_remaining <= units_initial),
  unique (clinic_id, idempotency_key)
);
create index if not exists logos_credit_lots_wallet_idx
  on public.logos_credit_lots (clinic_id, kind, expires_at);

create table if not exists public.logos_wallet_reservations (
  id              uuid primary key default gen_random_uuid(),
  clinic_id       text   not null,
  kind            text   not null check (kind in ('ai', 'whatsapp')),
  units           bigint not null check (units > 0),
  -- [{ "source": "included" | "lot", "lot_id": uuid|null, "units": n }, ...] in consumption order
  allocations     jsonb  not null,
  period_start    timestamptz,
  status          text   not null default 'held'
                  check (status in ('held', 'settled', 'released', 'expired')),
  charged_units   bigint check (charged_units is null or charged_units >= 0),
  uncharged_units bigint not null default 0 check (uncharged_units >= 0),
  feature         text,
  idempotency_key text   not null,
  failure_reason  text,
  expires_at      timestamptz not null,
  created_at      timestamptz not null default now(),
  closed_at       timestamptz,
  unique (clinic_id, idempotency_key)
);
create index if not exists logos_wallet_reservations_held_idx
  on public.logos_wallet_reservations (clinic_id, kind, expires_at) where status = 'held';

create table if not exists public.logos_wallet_ledger (
  entry_id          bigserial primary key,
  clinic_id         text   not null,
  kind              text   not null,
  entry_type        text   not null check (entry_type in (
                      'renew_included', 'purchase_credit', 'manual_credit', 'reserve',
                      'settle', 'release', 'expire_reservation', 'expire_lot', 'reverse_lot')),
  units             bigint not null,                 -- signed change of available balance
  included_after    bigint not null,
  purchased_after   bigint not null,
  reservation_id    uuid,
  lot_id            uuid,
  purchase_id       uuid,
  actor             text,
  reason            text,
  details           jsonb  not null default '{}'::jsonb,
  created_at        timestamptz not null default now()
);
create index if not exists logos_wallet_ledger_wallet_idx
  on public.logos_wallet_ledger (clinic_id, kind, created_at desc);

create table if not exists public.logos_admin_audit (
  audit_id   bigserial primary key,
  admin_id   text not null,
  action     text not null,
  clinic_id  text,
  reason     text not null check (length(btrim(reason)) >= 3),
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Internal LOGOS Unit conversion rates (owner only; never sent to clinics).
create table if not exists public.logos_unit_rates (
  kind          text not null check (kind in ('ai', 'whatsapp')),
  task          text not null,                   -- e.g. 'autocomplete', 'scribe', 'utility_message'
  units_per_use numeric(12, 4) not null check (units_per_use >= 0),
  per_1k_tokens numeric(12, 4) not null default 0 check (per_1k_tokens >= 0),
  updated_at    timestamptz not null default now(),
  updated_by    text,
  primary key (kind, task)
);

-- ---------------------------------------------------------------- append-only guard

create or replace function public.logos_forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception 'LOGOS: % rows are append-only', tg_table_name;
end;
$$;

drop trigger if exists logos_wallet_ledger_append_only on public.logos_wallet_ledger;
create trigger logos_wallet_ledger_append_only
  before update or delete on public.logos_wallet_ledger
  for each row execute function public.logos_forbid_change();

drop trigger if exists logos_admin_audit_append_only on public.logos_admin_audit;
create trigger logos_admin_audit_append_only
  before update or delete on public.logos_admin_audit
  for each row execute function public.logos_forbid_change();

-- ---------------------------------------------------------------- internal helpers

-- Locks (creating if needed) one wallet row. All entry points call this first.
create or replace function public.logos__lock_wallet(p_clinic text, p_kind text)
returns public.logos_wallets
language plpgsql
set search_path = public
as $$
declare
  w public.logos_wallets;
begin
  if p_clinic is null or length(btrim(p_clinic)) = 0 then
    raise exception 'LOGOS: clinic id required';
  end if;
  if p_kind not in ('ai', 'whatsapp') then
    raise exception 'LOGOS: unknown wallet kind %', p_kind;
  end if;
  insert into public.logos_wallets (clinic_id, kind) values (p_clinic, p_kind)
  on conflict (clinic_id, kind) do nothing;
  select * into w from public.logos_wallets
   where clinic_id = p_clinic and kind = p_kind
   for update;
  return w;
end;
$$;

create or replace function public.logos__purchased_balance(p_clinic text, p_kind text)
returns bigint
language sql stable
set search_path = public
as $$
  select coalesce(sum(units_remaining), 0)::bigint
    from public.logos_credit_lots
   where clinic_id = p_clinic and kind = p_kind
     and units_remaining > 0
     and reversed_at is null
     and (expires_at is null or expires_at > now());
$$;

create or replace function public.logos__policy(p_clinic text)
returns public.logos_wallet_policies
language sql stable
set search_path = public
as $$
  select * from public.logos_wallet_policies
   where clinic_id in (p_clinic, '*')
   order by (clinic_id = '*') asc
   limit 1;
$$;

create or replace function public.logos__write_ledger(
  p_clinic text, p_kind text, p_type text, p_units bigint,
  p_reservation uuid, p_lot uuid, p_purchase uuid,
  p_actor text, p_reason text, p_details jsonb
) returns void
language plpgsql
set search_path = public
as $$
declare
  inc bigint;
begin
  select included_balance into inc from public.logos_wallets where clinic_id = p_clinic and kind = p_kind;
  insert into public.logos_wallet_ledger (
    clinic_id, kind, entry_type, units, included_after, purchased_after,
    reservation_id, lot_id, purchase_id, actor, reason, details)
  values (
    p_clinic, p_kind, p_type, p_units, coalesce(inc, 0), public.logos__purchased_balance(p_clinic, p_kind),
    p_reservation, p_lot, p_purchase, p_actor, p_reason, coalesce(p_details, '{}'::jsonb));
end;
$$;

-- Returns units of one reservation to where they came from (last-taken first),
-- up to p_units. Included units from an earlier billing period are not returned
-- unless rollover is on. Returns the number of units actually returned.
create or replace function public.logos__return_units(r public.logos_wallet_reservations, p_units bigint)
returns bigint
language plpgsql
set search_path = public
as $$
declare
  w public.logos_wallets;
  a jsonb;
  remaining bigint := p_units;
  give bigint;
  returned bigint := 0;
  pol public.logos_wallet_policies;
begin
  if p_units <= 0 then
    return 0;
  end if;
  select * into w from public.logos_wallets where clinic_id = r.clinic_id and kind = r.kind;
  pol := public.logos__policy(r.clinic_id);
  for a in select value from jsonb_array_elements(r.allocations) with ordinality as t(value, ord) order by ord desc loop
    exit when remaining <= 0;
    give := least(remaining, (a->>'units')::bigint);
    if a->>'source' = 'included' then
      if r.period_start is not distinct from w.period_start or pol.rollover_included then
        update public.logos_wallets set included_balance = included_balance + give, updated_at = now()
         where clinic_id = r.clinic_id and kind = r.kind;
        returned := returned + give;
      end if;
    else
      -- not returned to a credit that has since expired or been reversed (forfeited)
      update public.logos_credit_lots set units_remaining = units_remaining + give
       where id = (a->>'lot_id')::uuid
         and reversed_at is null
         and (expires_at is null or expires_at > now());
      if found then
        returned := returned + give;
      end if;
    end if;
    remaining := remaining - give;
  end loop;
  return returned;
end;
$$;

-- Releases held reservations of one wallet whose time ran out (crash recovery).
create or replace function public.logos__expire_held(p_clinic text, p_kind text)
returns integer
language plpgsql
set search_path = public
as $$
declare
  r public.logos_wallet_reservations;
  n integer := 0;
  back bigint;
begin
  for r in select * from public.logos_wallet_reservations
            where clinic_id = p_clinic and kind = p_kind and status = 'held' and expires_at <= now()
            order by created_at
            for update loop
    back := public.logos__return_units(r, r.units);
    update public.logos_wallet_reservations
       set status = 'expired', closed_at = now(), charged_units = 0, failure_reason = 'reservation timed out'
     where id = r.id;
    perform public.logos__write_ledger(p_clinic, p_kind, 'expire_reservation', back, r.id, null, null,
                                       'system', 'reservation timed out', jsonb_build_object('reserved', r.units));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Zeroes purchased lots past their expiry date, with a ledger row each.
create or replace function public.logos__expire_lots(p_clinic text, p_kind text)
returns integer
language plpgsql
set search_path = public
as $$
declare
  l public.logos_credit_lots;
  n integer := 0;
begin
  for l in select * from public.logos_credit_lots
            where clinic_id = p_clinic and kind = p_kind and units_remaining > 0
              and reversed_at is null
              and expires_at is not null and expires_at <= now()
            for update loop
    update public.logos_credit_lots set units_remaining = 0 where id = l.id;
    perform public.logos__write_ledger(p_clinic, p_kind, 'expire_lot', -l.units_remaining, null, l.id, l.purchase_id,
                                       'system', 'purchased credit expired', '{}'::jsonb);
    n := n + 1;
  end loop;
  return n;
end;
$$;

create or replace function public.logos__balance_json(p_clinic text, p_kind text)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  w public.logos_wallets;
  held bigint;
  next_exp timestamptz;
  purchased bigint;
begin
  select * into w from public.logos_wallets where clinic_id = p_clinic and kind = p_kind;
  purchased := public.logos__purchased_balance(p_clinic, p_kind);
  select coalesce(sum(units), 0) into held from public.logos_wallet_reservations
   where clinic_id = p_clinic and kind = p_kind and status = 'held';
  select min(expires_at) into next_exp from public.logos_credit_lots
   where clinic_id = p_clinic and kind = p_kind and units_remaining > 0 and expires_at > now();
  return jsonb_build_object(
    'kind', p_kind,
    'included', coalesce(w.included_balance, 0),
    'includedAllowance', coalesce(w.included_allowance, 0),
    'purchased', purchased,
    'available', coalesce(w.included_balance, 0) + purchased,
    'held', held,
    'periodStart', w.period_start,
    'periodEnd', w.period_end,
    'nextPurchasedExpiry', next_exp);
end;
$$;

-- ---------------------------------------------------------------- public API (service role)

-- Current balance; also tidies expired lots and timed-out reservations.
create or replace function public.logos_wallet_balance(p_clinic text, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.logos__lock_wallet(p_clinic, p_kind);
  perform public.logos__expire_held(p_clinic, p_kind);
  perform public.logos__expire_lots(p_clinic, p_kind);
  return public.logos__balance_json(p_clinic, p_kind);
end;
$$;

-- Starts (or renews) the monthly included balance. Idempotent per period_start:
-- calling again for the same period changes nothing.
create or replace function public.logos_renew_included(
  p_clinic text, p_kind text, p_allowance bigint,
  p_period_start timestamptz, p_period_end timestamptz, p_actor text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.logos_wallets;
  pol public.logos_wallet_policies;
  new_balance bigint;
begin
  if p_allowance is null or p_allowance < 0 then
    raise exception 'LOGOS: allowance must be >= 0';
  end if;
  if p_period_end <= p_period_start then
    raise exception 'LOGOS: period end must be after period start';
  end if;
  w := public.logos__lock_wallet(p_clinic, p_kind);
  if w.period_start is not distinct from p_period_start then
    return jsonb_build_object('ok', true, 'renewed', false, 'balance', public.logos__balance_json(p_clinic, p_kind));
  end if;
  if w.period_start is not null and p_period_start < w.period_start then
    raise exception 'LOGOS: period % is older than the current period', p_period_start;
  end if;
  pol := public.logos__policy(p_clinic);
  new_balance := case when pol.rollover_included then w.included_balance + p_allowance else p_allowance end;
  update public.logos_wallets
     set included_balance = new_balance, included_allowance = p_allowance,
         period_start = p_period_start, period_end = p_period_end, updated_at = now()
   where clinic_id = p_clinic and kind = p_kind;
  perform public.logos__write_ledger(p_clinic, p_kind, 'renew_included', new_balance - w.included_balance,
                                     null, null, null, coalesce(p_actor, 'system'), 'monthly included balance',
                                     jsonb_build_object('allowance', p_allowance, 'rollover', pol.rollover_included,
                                                        'periodStart', p_period_start, 'periodEnd', p_period_end));
  return jsonb_build_object('ok', true, 'renewed', true, 'balance', public.logos__balance_json(p_clinic, p_kind));
end;
$$;

-- Holds p_units before an AI call or WhatsApp send. Idempotent per (clinic, key):
-- the same key returns the same reservation. Never goes below zero: if the
-- balance is short, nothing is held and ok=false.
create or replace function public.logos_reserve_units(
  p_clinic text, p_kind text, p_units bigint, p_idempotency_key text,
  p_feature text default null, p_ttl_seconds integer default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.logos_wallets;
  pol public.logos_wallet_policies;
  existing public.logos_wallet_reservations;
  l record;
  need bigint := p_units;
  take bigint;
  allocs jsonb := '[]'::jsonb;
  available bigint;
  res_id uuid;
  ttl integer;
  pass integer;
begin
  if p_units is null or p_units <= 0 then
    raise exception 'LOGOS: units must be > 0';
  end if;
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 8 then
    raise exception 'LOGOS: idempotency key required';
  end if;

  w := public.logos__lock_wallet(p_clinic, p_kind);

  select * into existing from public.logos_wallet_reservations
   where clinic_id = p_clinic and idempotency_key = p_idempotency_key;
  if found then
    if existing.kind <> p_kind or existing.units <> p_units then
      raise exception 'LOGOS: idempotency key reused with different parameters';
    end if;
    return jsonb_build_object('ok', true, 'reservationId', existing.id, 'status', existing.status,
                              'replayed', true, 'balance', public.logos__balance_json(p_clinic, p_kind));
  end if;

  perform public.logos__expire_held(p_clinic, p_kind);
  perform public.logos__expire_lots(p_clinic, p_kind);
  select * into w from public.logos_wallets where clinic_id = p_clinic and kind = p_kind;

  available := w.included_balance + public.logos__purchased_balance(p_clinic, p_kind);
  if available < p_units then
    return jsonb_build_object('ok', false, 'code', 'INSUFFICIENT_UNITS', 'available', available,
                              'requested', p_units, 'balance', public.logos__balance_json(p_clinic, p_kind));
  end if;

  pol := public.logos__policy(p_clinic);
  ttl := coalesce(p_ttl_seconds, pol.reservation_ttl_seconds);
  if ttl < 30 or ttl > 86400 then
    raise exception 'LOGOS: reservation ttl out of range';
  end if;

  -- pass 1/2 = included then purchased (or the reverse, per policy)
  for pass in 1..2 loop
    exit when need <= 0;
    if (pass = 1) = (pol.consumption_order = 'included_first') then
      take := least(need, w.included_balance);
      if take > 0 then
        update public.logos_wallets set included_balance = included_balance - take, updated_at = now()
         where clinic_id = p_clinic and kind = p_kind;
        allocs := allocs || jsonb_build_array(jsonb_build_object('source', 'included', 'lot_id', null, 'units', take));
        need := need - take;
      end if;
    else
      -- purchased lots: soonest expiry first, then oldest
      for l in select id, units_remaining from public.logos_credit_lots
                where clinic_id = p_clinic and kind = p_kind and units_remaining > 0
                  and reversed_at is null
                  and (expires_at is null or expires_at > now())
                order by expires_at asc nulls last, created_at asc
                for update loop
        exit when need <= 0;
        take := least(need, l.units_remaining);
        update public.logos_credit_lots set units_remaining = units_remaining - take where id = l.id;
        allocs := allocs || jsonb_build_array(jsonb_build_object('source', 'lot', 'lot_id', l.id, 'units', take));
        need := need - take;
      end loop;
    end if;
  end loop;

  if need > 0 then
    raise exception 'LOGOS: allocation mismatch';   -- cannot happen; rolls everything back
  end if;

  insert into public.logos_wallet_reservations (clinic_id, kind, units, allocations, period_start,
                                                feature, idempotency_key, expires_at)
  values (p_clinic, p_kind, p_units, allocs, w.period_start, p_feature, p_idempotency_key,
          now() + make_interval(secs => ttl))
  returning id into res_id;

  perform public.logos__write_ledger(p_clinic, p_kind, 'reserve', -p_units, res_id, null, null,
                                     'system', null, jsonb_build_object('feature', p_feature, 'allocations', allocs));
  return jsonb_build_object('ok', true, 'reservationId', res_id, 'status', 'held', 'replayed', false,
                            'balance', public.logos__balance_json(p_clinic, p_kind));
end;
$$;

-- Charges the measured usage (at most what was held) and returns the rest.
-- Idempotent: settling a settled reservation returns the earlier result.
create or replace function public.logos_settle_reservation(
  p_reservation uuid, p_actual_units bigint, p_details jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.logos_wallet_reservations;
  charge bigint;
  back bigint;
begin
  select * into r from public.logos_wallet_reservations where id = p_reservation;
  if not found then
    raise exception 'LOGOS: reservation not found';
  end if;
  perform public.logos__lock_wallet(r.clinic_id, r.kind);
  select * into r from public.logos_wallet_reservations where id = p_reservation for update;

  if r.status = 'settled' then
    return jsonb_build_object('ok', true, 'replayed', true, 'charged', r.charged_units,
                              'balance', public.logos__balance_json(r.clinic_id, r.kind));
  end if;
  if r.status <> 'held' then
    return jsonb_build_object('ok', false, 'code', 'RESERVATION_CLOSED', 'status', r.status,
                              'balance', public.logos__balance_json(r.clinic_id, r.kind));
  end if;
  if p_actual_units is null or p_actual_units < 0 then
    raise exception 'LOGOS: actual units must be >= 0';
  end if;

  charge := least(p_actual_units, r.units);
  back := public.logos__return_units(r, r.units - charge);
  update public.logos_wallet_reservations
     set status = 'settled', charged_units = charge,
         uncharged_units = greatest(p_actual_units - r.units, 0), closed_at = now()
   where id = r.id;
  perform public.logos__write_ledger(r.clinic_id, r.kind, 'settle', back, r.id, null, null, 'system', null,
                                     coalesce(p_details, '{}'::jsonb) || jsonb_build_object(
                                       'reserved', r.units, 'charged', charge, 'measured', p_actual_units,
                                       'feature', r.feature));
  return jsonb_build_object('ok', true, 'replayed', false, 'charged', charge,
                            'uncharged', greatest(p_actual_units - r.units, 0),
                            'balance', public.logos__balance_json(r.clinic_id, r.kind));
end;
$$;

-- Cancels a held reservation (the AI call or message failed): everything is returned.
create or replace function public.logos_release_reservation(p_reservation uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.logos_wallet_reservations;
  back bigint;
begin
  select * into r from public.logos_wallet_reservations where id = p_reservation;
  if not found then
    raise exception 'LOGOS: reservation not found';
  end if;
  perform public.logos__lock_wallet(r.clinic_id, r.kind);
  select * into r from public.logos_wallet_reservations where id = p_reservation for update;

  if r.status in ('released', 'expired') then
    return jsonb_build_object('ok', true, 'replayed', true, 'balance', public.logos__balance_json(r.clinic_id, r.kind));
  end if;
  if r.status = 'settled' then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_SETTLED',
                              'balance', public.logos__balance_json(r.clinic_id, r.kind));
  end if;

  back := public.logos__return_units(r, r.units);
  update public.logos_wallet_reservations
     set status = 'released', charged_units = 0, failure_reason = left(p_reason, 500), closed_at = now()
   where id = r.id;
  perform public.logos__write_ledger(r.clinic_id, r.kind, 'release', back, r.id, null, null, 'system',
                                     left(p_reason, 500), jsonb_build_object('reserved', r.units, 'feature', r.feature));
  return jsonb_build_object('ok', true, 'replayed', false, 'balance', public.logos__balance_json(r.clinic_id, r.kind));
end;
$$;

-- Releases timed-out reservations of every wallet (for a scheduled job).
create or replace function public.logos_expire_reservations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  w record;
  n integer := 0;
begin
  for w in select distinct clinic_id, kind from public.logos_wallet_reservations
            where status = 'held' and expires_at <= now() loop
    perform public.logos__lock_wallet(w.clinic_id, w.kind);
    n := n + public.logos__expire_held(w.clinic_id, w.kind);
  end loop;
  return n;
end;
$$;

-- A clinic asks to buy a package. Stays pending; nothing is credited.
create or replace function public.logos_create_purchase(
  p_clinic text, p_package text, p_idempotency_key text, p_requested_by text, p_payment_method text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  pkg public.logos_credit_packages;
  p public.logos_credit_purchases;
begin
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 8 then
    raise exception 'LOGOS: idempotency key required';
  end if;
  select * into p from public.logos_credit_purchases where clinic_id = p_clinic and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('ok', true, 'replayed', true, 'purchaseId', p.id, 'status', p.status);
  end if;
  select * into pkg from public.logos_credit_packages where id = p_package;
  if not found or not pkg.active then
    return jsonb_build_object('ok', false, 'code', 'PACKAGE_UNAVAILABLE');
  end if;
  insert into public.logos_credit_purchases (clinic_id, package_id, kind, units, price_iqd, estimated_cost_iqd,
                                             validity_days, idempotency_key, requested_by, payment_method)
  values (p_clinic, pkg.id, pkg.kind, pkg.units, pkg.price_iqd, pkg.estimated_cost_iqd, pkg.validity_days,
          p_idempotency_key, coalesce(p_requested_by, 'clinic'), left(p_payment_method, 40))
  returning * into p;
  return jsonb_build_object('ok', true, 'replayed', false, 'purchaseId', p.id, 'status', p.status);
end;
$$;

-- The LOGOS owner confirms the payment arrived. Only now are units credited.
-- Idempotent: confirming twice credits once.
create or replace function public.logos_confirm_purchase(
  p_purchase uuid, p_admin text, p_reason text, p_payment_reference text default null, p_payment_fee_iqd bigint default 0
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.logos_credit_purchases;
  lot_id uuid;
  receipt bigint;
begin
  if p_admin is null or length(btrim(p_admin)) = 0 then
    raise exception 'LOGOS: admin id required';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'LOGOS: a reason is required';
  end if;
  select * into p from public.logos_credit_purchases where id = p_purchase;
  if not found then
    raise exception 'LOGOS: purchase not found';
  end if;
  perform public.logos__lock_wallet(p.clinic_id, p.kind);
  select * into p from public.logos_credit_purchases where id = p_purchase for update;
  if p.status = 'confirmed' then
    return jsonb_build_object('ok', true, 'replayed', true, 'receiptNumber', p.receipt_number,
                              'balance', public.logos__balance_json(p.clinic_id, p.kind));
  end if;
  if p.status <> 'pending' then
    return jsonb_build_object('ok', false, 'code', 'PURCHASE_NOT_PENDING', 'status', p.status);
  end if;

  receipt := nextval('public.logos_receipt_number_seq');
  update public.logos_credit_purchases
     set status = 'confirmed', decided_by = p_admin, decision_reason = p_reason,
         payment_reference = left(p_payment_reference, 120), payment_fee_iqd = greatest(coalesce(p_payment_fee_iqd, 0), 0),
         receipt_number = receipt, decided_at = now()
   where id = p.id;
  insert into public.logos_credit_lots (clinic_id, kind, source, purchase_id, units_initial, units_remaining,
                                        expires_at, created_by)
  values (p.clinic_id, p.kind, 'purchase', p.id, p.units, p.units,
          case when p.validity_days is null then null else now() + make_interval(days => p.validity_days) end,
          p_admin)
  returning id into lot_id;
  perform public.logos__write_ledger(p.clinic_id, p.kind, 'purchase_credit', p.units, null, lot_id, p.id,
                                     p_admin, p_reason, jsonb_build_object('package', p.package_id, 'receipt', receipt));
  insert into public.logos_admin_audit (admin_id, action, clinic_id, reason, details)
  values (p_admin, 'CONFIRM_CREDIT_PURCHASE', p.clinic_id, p_reason,
          jsonb_build_object('purchaseId', p.id, 'units', p.units, 'priceIqd', p.price_iqd, 'receipt', receipt,
                             'paymentReference', left(p_payment_reference, 120)));
  return jsonb_build_object('ok', true, 'replayed', false, 'receiptNumber', receipt, 'lotId', lot_id,
                            'balance', public.logos__balance_json(p.clinic_id, p.kind));
end;
$$;

create or replace function public.logos_reject_purchase(p_purchase uuid, p_admin text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.logos_credit_purchases;
begin
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'LOGOS: a reason is required';
  end if;
  select * into p from public.logos_credit_purchases where id = p_purchase for update;
  if not found then
    raise exception 'LOGOS: purchase not found';
  end if;
  if p.status = 'rejected' then
    return jsonb_build_object('ok', true, 'replayed', true);
  end if;
  if p.status <> 'pending' then
    return jsonb_build_object('ok', false, 'code', 'PURCHASE_NOT_PENDING', 'status', p.status);
  end if;
  update public.logos_credit_purchases
     set status = 'rejected', decided_by = p_admin, decision_reason = p_reason, decided_at = now()
   where id = p.id;
  insert into public.logos_admin_audit (admin_id, action, clinic_id, reason, details)
  values (p_admin, 'REJECT_CREDIT_PURCHASE', p.clinic_id, p_reason, jsonb_build_object('purchaseId', p.id));
  return jsonb_build_object('ok', true, 'replayed', false);
end;
$$;

-- Owner grants units by hand (goodwill, correction). Reason is mandatory and audited.
create or replace function public.logos_manual_credit(
  p_clinic text, p_kind text, p_units bigint, p_admin text, p_reason text,
  p_idempotency_key text, p_validity_days integer default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  existing public.logos_credit_lots;
  lot_id uuid;
begin
  if p_units is null or p_units <= 0 then
    raise exception 'LOGOS: units must be > 0';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'LOGOS: a reason is required';
  end if;
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 8 then
    raise exception 'LOGOS: idempotency key required';
  end if;
  perform public.logos__lock_wallet(p_clinic, p_kind);
  select * into existing from public.logos_credit_lots where clinic_id = p_clinic and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('ok', true, 'replayed', true, 'lotId', existing.id,
                              'balance', public.logos__balance_json(p_clinic, p_kind));
  end if;
  insert into public.logos_credit_lots (clinic_id, kind, source, units_initial, units_remaining, expires_at,
                                        idempotency_key, created_by)
  values (p_clinic, p_kind, 'manual', p_units, p_units,
          case when p_validity_days is null then null else now() + make_interval(days => p_validity_days) end,
          p_idempotency_key, p_admin)
  returning id into lot_id;
  perform public.logos__write_ledger(p_clinic, p_kind, 'manual_credit', p_units, null, lot_id, null,
                                     p_admin, p_reason, '{}'::jsonb);
  insert into public.logos_admin_audit (admin_id, action, clinic_id, reason, details)
  values (p_admin, 'MANUAL_CREDIT', p_clinic, p_reason,
          jsonb_build_object('kind', p_kind, 'units', p_units, 'lotId', lot_id));
  return jsonb_build_object('ok', true, 'replayed', false, 'lotId', lot_id,
                            'balance', public.logos__balance_json(p_clinic, p_kind));
end;
$$;

-- Owner reverses a wrong credit: removes what is left of that lot (units already
-- used cannot be taken back and are reported). A reversed purchase is marked 'reversed'.
create or replace function public.logos_reverse_lot(p_lot uuid, p_admin text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.logos_credit_lots;
  removed bigint;
begin
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'LOGOS: a reason is required';
  end if;
  select * into l from public.logos_credit_lots where id = p_lot;
  if not found then
    raise exception 'LOGOS: credit not found';
  end if;
  perform public.logos__lock_wallet(l.clinic_id, l.kind);
  select * into l from public.logos_credit_lots where id = p_lot for update;
  if l.reversed_at is not null then
    return jsonb_build_object('ok', true, 'replayed', true, 'removed', 0,
                              'balance', public.logos__balance_json(l.clinic_id, l.kind));
  end if;
  -- an expired credit has nothing left to remove from the balance
  removed := case when l.expires_at is not null and l.expires_at <= now() then 0 else l.units_remaining end;
  update public.logos_credit_lots set units_remaining = 0, reversed_at = now() where id = l.id;
  if l.purchase_id is not null then
    update public.logos_credit_purchases set status = 'reversed' where id = l.purchase_id and status = 'confirmed';
  end if;
  perform public.logos__write_ledger(l.clinic_id, l.kind, 'reverse_lot', -removed, null, l.id, l.purchase_id,
                                     p_admin, p_reason, jsonb_build_object('alreadyUsed', l.units_initial - removed));
  insert into public.logos_admin_audit (admin_id, action, clinic_id, reason, details)
  values (p_admin, 'REVERSE_CREDIT', l.clinic_id, p_reason,
          jsonb_build_object('lotId', l.id, 'removed', removed, 'alreadyUsed', l.units_initial - removed));
  return jsonb_build_object('ok', true, 'removed', removed, 'alreadyUsed', l.units_initial - removed,
                            'balance', public.logos__balance_json(l.clinic_id, l.kind));
end;
$$;

-- ---------------------------------------------------------------- access: server (service role) only

alter table public.logos_wallet_policies     enable row level security;
alter table public.logos_wallets             enable row level security;
alter table public.logos_credit_packages     enable row level security;
alter table public.logos_credit_purchases    enable row level security;
alter table public.logos_credit_lots         enable row level security;
alter table public.logos_wallet_reservations enable row level security;
alter table public.logos_wallet_ledger       enable row level security;
alter table public.logos_admin_audit         enable row level security;
alter table public.logos_unit_rates          enable row level security;

revoke all on public.logos_wallet_policies, public.logos_wallets, public.logos_credit_packages,
              public.logos_credit_purchases, public.logos_credit_lots, public.logos_wallet_reservations,
              public.logos_wallet_ledger, public.logos_admin_audit, public.logos_unit_rates
  from anon, authenticated;
revoke all on sequence public.logos_wallet_ledger_entry_id_seq, public.logos_admin_audit_audit_id_seq,
                       public.logos_receipt_number_seq
  from anon, authenticated;

-- Reads for the owner panel and reports; all writes go through the functions above.
grant select on public.logos_wallet_policies, public.logos_wallets, public.logos_credit_packages,
                public.logos_credit_purchases, public.logos_credit_lots, public.logos_wallet_reservations,
                public.logos_wallet_ledger, public.logos_admin_audit, public.logos_unit_rates
  to service_role;
grant insert, update on public.logos_credit_packages, public.logos_unit_rates, public.logos_wallet_policies
  to service_role;

do $$
declare
  f text;
begin
  foreach f in array array[
    'logos_forbid_change()',
    'logos__lock_wallet(text, text)',
    'logos__purchased_balance(text, text)',
    'logos__policy(text)',
    'logos__write_ledger(text, text, text, bigint, uuid, uuid, uuid, text, text, jsonb)',
    'logos__return_units(public.logos_wallet_reservations, bigint)',
    'logos__expire_held(text, text)',
    'logos__expire_lots(text, text)',
    'logos__balance_json(text, text)',
    'logos_wallet_balance(text, text)',
    'logos_renew_included(text, text, bigint, timestamptz, timestamptz, text)',
    'logos_reserve_units(text, text, bigint, text, text, integer)',
    'logos_settle_reservation(uuid, bigint, jsonb)',
    'logos_release_reservation(uuid, text)',
    'logos_expire_reservations()',
    'logos_create_purchase(text, text, text, text, text)',
    'logos_confirm_purchase(uuid, text, text, text, bigint)',
    'logos_reject_purchase(uuid, text, text)',
    'logos_manual_credit(text, text, bigint, text, text, text, integer)',
    'logos_reverse_lot(uuid, text, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'logos_wallet_balance(text, text)',
    'logos_renew_included(text, text, bigint, timestamptz, timestamptz, text)',
    'logos_reserve_units(text, text, bigint, text, text, integer)',
    'logos_settle_reservation(uuid, bigint, jsonb)',
    'logos_release_reservation(uuid, text)',
    'logos_expire_reservations()',
    'logos_create_purchase(text, text, text, text, text)',
    'logos_confirm_purchase(uuid, text, text, text, bigint)',
    'logos_reject_purchase(uuid, text, text)',
    'logos_manual_credit(text, text, bigint, text, text, text, integer)',
    'logos_reverse_lot(uuid, text, text)'
  ] loop
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end;
$$;
