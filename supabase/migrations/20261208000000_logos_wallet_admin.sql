-- LOGOS Clinic wallet, part 2: owner control room and the clinic "Usage & Credits" page.
--
-- * Owner: credit packages (with internal cost and target margin), unit rates,
--   wallet policies, purchase review, contribution report, wallet audit.
--   Every owner change needs an admin id and a written reason and is audited.
-- * Clinic: active packages (prices and units only: never cost or margin), its own
--   purchases and receipts, its own usage history (LOGOS Units only).
-- * A clinic may have at most 5 pending top-up requests at a time.
--
-- Requires 20261207000000_logos_wallet_ledger.sql. Safe to run more than once.
-- Adds functions only; changes no table.

-- ---------------------------------------------------------------- helpers

create or replace function public.logos__require_admin(p_admin text, p_reason text)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_admin is null or length(btrim(p_admin)) = 0 then
    raise exception 'LOGOS: admin id required';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'LOGOS: a reason is required';
  end if;
end;
$$;

create or replace function public.logos__package_json(p public.logos_credit_packages, p_internal boolean)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
           'id', p.id, 'kind', p.kind, 'nameAr', p.name_ar, 'nameEn', p.name_en,
           'units', p.units, 'priceIqd', p.price_iqd, 'validityDays', p.validity_days,
           'active', p.active, 'sortOrder', p.sort_order)
      || case when p_internal then jsonb_build_object(
           'estimatedCostIqd', p.estimated_cost_iqd,
           'targetMarginPct', p.target_margin_pct,
           'marginPct', round((p.price_iqd - p.estimated_cost_iqd) * 100.0 / p.price_iqd, 2),
           'updatedAt', p.updated_at, 'updatedBy', p.updated_by)
         else '{}'::jsonb end
$$;

-- ---------------------------------------------------------------- packages

create or replace function public.logos_list_packages(p_internal boolean default false)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(public.logos__package_json(p, p_internal) order by p.kind, p.sort_order, p.price_iqd), '[]'::jsonb)
    from public.logos_credit_packages p
   where p_internal or p.active
$$;

create or replace function public.logos_upsert_package(p_admin text, p_reason text, p_package jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id    text := lower(btrim(coalesce(p_package ->> 'id', '')));
  v_kind  text := p_package ->> 'kind';
  v_ar    text := btrim(coalesce(p_package ->> 'nameAr', ''));
  v_en    text := btrim(coalesce(p_package ->> 'nameEn', ''));
  v_units bigint;
  v_price bigint;
  v_cost  bigint;
  v_valid integer;
  v_margin numeric;
  before  jsonb;
  pkg     public.logos_credit_packages;
begin
  perform public.logos__require_admin(p_admin, p_reason);
  if v_id !~ '^[a-z0-9][a-z0-9_-]{1,39}$' then
    raise exception 'LOGOS: package id must be 2-40 characters: a-z, 0-9, - or _';
  end if;
  if v_kind is null or v_kind not in ('ai', 'whatsapp') then
    raise exception 'LOGOS: package kind must be ai or whatsapp';
  end if;
  if length(v_ar) = 0 or length(v_en) = 0 or length(v_ar) > 80 or length(v_en) > 80 then
    raise exception 'LOGOS: Arabic and English names are required (max 80 characters)';
  end if;
  v_units  := (p_package ->> 'units')::bigint;
  v_price  := (p_package ->> 'priceIqd')::bigint;
  v_cost   := coalesce(nullif(p_package ->> 'estimatedCostIqd', '')::bigint, 0);
  v_valid  := nullif(p_package ->> 'validityDays', '')::integer;
  v_margin := nullif(p_package ->> 'targetMarginPct', '')::numeric;
  if v_units is null or v_units <= 0 then raise exception 'LOGOS: units must be > 0'; end if;
  if v_price is null or v_price <= 0 then raise exception 'LOGOS: price must be > 0'; end if;
  if v_cost < 0 then raise exception 'LOGOS: estimated cost cannot be negative'; end if;
  if v_valid is not null and v_valid <= 0 then raise exception 'LOGOS: validity must be > 0 days or empty'; end if;
  if v_margin is not null and (v_margin < 0 or v_margin > 100) then raise exception 'LOGOS: target margin must be 0-100'; end if;

  select public.logos__package_json(p, true) into before from public.logos_credit_packages p where p.id = v_id;
  insert into public.logos_credit_packages as t
         (id, kind, name_ar, name_en, units, price_iqd, validity_days, estimated_cost_iqd, target_margin_pct,
          active, sort_order, updated_at, updated_by)
  values (v_id, v_kind, v_ar, v_en, v_units, v_price, v_valid, v_cost, v_margin,
          coalesce((p_package ->> 'active')::boolean, true), coalesce((p_package ->> 'sortOrder')::integer, 0),
          now(), p_admin)
  on conflict (id) do update
     set kind = excluded.kind, name_ar = excluded.name_ar, name_en = excluded.name_en, units = excluded.units,
         price_iqd = excluded.price_iqd, validity_days = excluded.validity_days,
         estimated_cost_iqd = excluded.estimated_cost_iqd, target_margin_pct = excluded.target_margin_pct,
         active = excluded.active, sort_order = excluded.sort_order, updated_at = now(), updated_by = p_admin
  returning * into pkg;
  insert into public.logos_admin_audit (admin_id, action, clinic_id, reason, details)
  values (p_admin, case when before is null then 'CREATE_PACKAGE' else 'UPDATE_PACKAGE' end, null, p_reason,
          jsonb_build_object('before', before, 'after', public.logos__package_json(pkg, true)));
  return jsonb_build_object('ok', true, 'created', before is null, 'package', public.logos__package_json(pkg, true));
end;
$$;

-- ---------------------------------------------------------------- unit rates and policies

create or replace function public.logos_list_unit_rates()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'kind', r.kind, 'task', r.task, 'unitsPerUse', r.units_per_use, 'per1kTokens', r.per_1k_tokens,
           'updatedAt', r.updated_at, 'updatedBy', r.updated_by) order by r.kind, r.task), '[]'::jsonb)
    from public.logos_unit_rates r
$$;

create or replace function public.logos_upsert_unit_rate(
  p_admin text, p_reason text, p_kind text, p_task text, p_units_per_use numeric, p_per_1k_tokens numeric
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  before jsonb;
begin
  perform public.logos__require_admin(p_admin, p_reason);
  if p_kind is null or p_kind not in ('ai', 'whatsapp') then
    raise exception 'LOGOS: rate kind must be ai or whatsapp';
  end if;
  if p_task is null or p_task !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'LOGOS: invalid task name';
  end if;
  if p_units_per_use is null or p_units_per_use < 0 or p_units_per_use > 100000
     or coalesce(p_per_1k_tokens, 0) < 0 or coalesce(p_per_1k_tokens, 0) > 100000 then
    raise exception 'LOGOS: rates must be between 0 and 100000';
  end if;
  select jsonb_build_object('unitsPerUse', units_per_use, 'per1kTokens', per_1k_tokens) into before
    from public.logos_unit_rates where kind = p_kind and task = p_task;
  insert into public.logos_unit_rates (kind, task, units_per_use, per_1k_tokens, updated_at, updated_by)
  values (p_kind, p_task, p_units_per_use, coalesce(p_per_1k_tokens, 0), now(), p_admin)
  on conflict (kind, task) do update
     set units_per_use = excluded.units_per_use, per_1k_tokens = excluded.per_1k_tokens,
         updated_at = now(), updated_by = p_admin;
  insert into public.logos_admin_audit (admin_id, action, clinic_id, reason, details)
  values (p_admin, 'SET_UNIT_RATE', null, p_reason,
          jsonb_build_object('kind', p_kind, 'task', p_task, 'before', before,
                             'after', jsonb_build_object('unitsPerUse', p_units_per_use, 'per1kTokens', coalesce(p_per_1k_tokens, 0))));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.logos_list_policies()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'clinicId', p.clinic_id, 'consumptionOrder', p.consumption_order, 'rolloverIncluded', p.rollover_included,
           'reservationTtlSeconds', p.reservation_ttl_seconds, 'updatedAt', p.updated_at, 'updatedBy', p.updated_by)
           order by (p.clinic_id <> '*'), p.clinic_id), '[]'::jsonb)
    from public.logos_wallet_policies p
$$;

create or replace function public.logos_upsert_policy(
  p_admin text, p_reason text, p_clinic text, p_consumption_order text, p_rollover_included boolean, p_reservation_ttl_seconds integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  before jsonb;
begin
  perform public.logos__require_admin(p_admin, p_reason);
  if p_clinic is null or (p_clinic <> '*' and p_clinic !~ '^[A-Za-z0-9_-]{1,64}$') then
    raise exception 'LOGOS: invalid clinic id';
  end if;
  if p_consumption_order not in ('included_first', 'purchased_first') then
    raise exception 'LOGOS: consumption order must be included_first or purchased_first';
  end if;
  if p_reservation_ttl_seconds is null or p_reservation_ttl_seconds not between 30 and 86400 then
    raise exception 'LOGOS: reservation timeout must be 30-86400 seconds';
  end if;
  select to_jsonb(p) - 'updated_at' - 'updated_by' into before from public.logos_wallet_policies p where clinic_id = p_clinic;
  insert into public.logos_wallet_policies (clinic_id, consumption_order, rollover_included, reservation_ttl_seconds, updated_at, updated_by)
  values (p_clinic, p_consumption_order, coalesce(p_rollover_included, false), p_reservation_ttl_seconds, now(), p_admin)
  on conflict (clinic_id) do update
     set consumption_order = excluded.consumption_order, rollover_included = excluded.rollover_included,
         reservation_ttl_seconds = excluded.reservation_ttl_seconds, updated_at = now(), updated_by = p_admin;
  insert into public.logos_admin_audit (admin_id, action, clinic_id, reason, details)
  values (p_admin, 'SET_WALLET_POLICY', nullif(p_clinic, '*'), p_reason,
          jsonb_build_object('before', before, 'after', jsonb_build_object(
            'consumptionOrder', p_consumption_order, 'rolloverIncluded', coalesce(p_rollover_included, false),
            'reservationTtlSeconds', p_reservation_ttl_seconds)));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- purchases

-- Same as part 1, plus: at most 5 pending requests per clinic.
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
  if (select count(*) from public.logos_credit_purchases where clinic_id = p_clinic and status = 'pending') >= 5 then
    return jsonb_build_object('ok', false, 'code', 'TOO_MANY_PENDING');
  end if;
  insert into public.logos_credit_purchases (clinic_id, package_id, kind, units, price_iqd, estimated_cost_iqd,
                                             validity_days, idempotency_key, requested_by, payment_method)
  values (p_clinic, pkg.id, pkg.kind, pkg.units, pkg.price_iqd, pkg.estimated_cost_iqd, pkg.validity_days,
          p_idempotency_key, coalesce(p_requested_by, 'clinic'), left(p_payment_method, 40))
  returning * into p;
  return jsonb_build_object('ok', true, 'replayed', false, 'purchaseId', p.id, 'status', p.status);
end;
$$;

-- The clinic adds the transfer reference to its own pending request.
create or replace function public.logos_attach_payment_reference(p_clinic text, p_purchase uuid, p_reference text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.logos_credit_purchases;
  ref text := left(btrim(coalesce(p_reference, '')), 120);
begin
  if length(ref) < 3 then
    raise exception 'LOGOS: payment reference is too short';
  end if;
  select * into p from public.logos_credit_purchases where id = p_purchase and clinic_id = p_clinic for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'PURCHASE_NOT_FOUND');
  end if;
  if p.status <> 'pending' then
    return jsonb_build_object('ok', false, 'code', 'PURCHASE_NOT_PENDING', 'status', p.status);
  end if;
  update public.logos_credit_purchases set payment_reference = ref where id = p.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Same as part 1, except an empty payment reference keeps the one the clinic gave.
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
  ref text;
begin
  perform public.logos__require_admin(p_admin, p_reason);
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

  ref := coalesce(left(nullif(btrim(p_payment_reference), ''), 120), p.payment_reference);
  receipt := nextval('public.logos_receipt_number_seq');
  update public.logos_credit_purchases
     set status = 'confirmed', decided_by = p_admin, decision_reason = p_reason,
         payment_reference = ref, payment_fee_iqd = greatest(coalesce(p_payment_fee_iqd, 0), 0),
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
                             'paymentReference', ref));
  return jsonb_build_object('ok', true, 'replayed', false, 'receiptNumber', receipt, 'lotId', lot_id,
                            'balance', public.logos__balance_json(p.clinic_id, p.kind));
end;
$$;

-- Purchases, newest first. Clinic view (p_internal = false) needs a clinic id and
-- leaves out cost, fees and who decided; the owner view has everything.
create or replace function public.logos_list_purchases(
  p_clinic text default null, p_status text default null, p_limit integer default 100, p_internal boolean default false
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not p_internal and p_clinic is null then
    raise exception 'LOGOS: clinic id required';
  end if;
  return (
    select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb)
      from (
        select p.created_at,
               jsonb_build_object(
                 'id', p.id, 'kind', p.kind, 'packageId', p.package_id,
                 'packageNameAr', k.name_ar, 'packageNameEn', k.name_en,
                 'units', p.units, 'priceIqd', p.price_iqd, 'validityDays', p.validity_days,
                 'status', p.status, 'paymentMethod', p.payment_method, 'paymentReference', p.payment_reference,
                 'receiptNumber', p.receipt_number, 'createdAt', p.created_at, 'decidedAt', p.decided_at,
                 'requestedBy', p.requested_by,
                 'expiresAt', l.expires_at,
                 'decisionNote', case when p.status = 'rejected' then p.decision_reason end)
               || case when p_internal then jsonb_build_object(
                    'clinicId', p.clinic_id, 'estimatedCostIqd', p.estimated_cost_iqd,
                    'paymentFeeIqd', p.payment_fee_iqd, 'decidedBy', p.decided_by, 'decisionReason', p.decision_reason,
                    'lotId', l.id,
                    'contributionIqd', case when p.status = 'confirmed'
                                            then p.price_iqd - p.estimated_cost_iqd - p.payment_fee_iqd end,
                    'unitsRemaining', l.units_remaining)
                  else '{}'::jsonb end as j
          from public.logos_credit_purchases p
          left join public.logos_credit_packages k on k.id = p.package_id
          left join public.logos_credit_lots l on l.purchase_id = p.id
         where (p_clinic is null or p.clinic_id = p_clinic)
           and (p_status is null or p.status = p_status)
         order by p.created_at desc
         limit greatest(1, least(coalesce(p_limit, 100), 500))
      ) x
  );
end;
$$;

-- ---------------------------------------------------------------- clinic usage history

-- Units only. Charges come from settled reservations; credits and expiries from the ledger.
create or replace function public.logos_wallet_history(
  p_clinic text, p_kind text, p_since timestamptz default null, p_limit integer default 50
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  since timestamptz := coalesce(p_since, date_trunc('month', now()));
  lim integer := greatest(1, least(coalesce(p_limit, 50), 200));
begin
  if p_kind is null or p_kind not in ('ai', 'whatsapp') then
    raise exception 'LOGOS: kind must be ai or whatsapp';
  end if;
  return jsonb_build_object(
    'since', since,
    'byFeature', (
      select coalesce(jsonb_agg(jsonb_build_object('feature', f.feature, 'units', f.units, 'uses', f.uses)
                                order by f.units desc), '[]'::jsonb)
        from (select coalesce(r.feature, 'other') as feature, sum(r.charged_units) as units, count(*) as uses
                from public.logos_wallet_reservations r
               where r.clinic_id = p_clinic and r.kind = p_kind and r.status = 'settled'
                 and r.charged_units > 0 and r.closed_at >= since
               group by 1) f),
    'entries', (
      select coalesce(jsonb_agg(e.j order by e.at desc), '[]'::jsonb)
        from (
          select u.at, u.j from (
            select r.closed_at as at,
                   jsonb_build_object('at', r.closed_at, 'type', 'usage', 'feature', r.feature,
                                      'units', -r.charged_units) as j
              from public.logos_wallet_reservations r
             where r.clinic_id = p_clinic and r.kind = p_kind and r.status = 'settled' and r.charged_units > 0
            union all
            select g.created_at,
                   jsonb_build_object('at', g.created_at, 'type', g.entry_type, 'units', g.units,
                                      'receipt', g.details -> 'receipt')
              from public.logos_wallet_ledger g
             where g.clinic_id = p_clinic and g.kind = p_kind
               and g.entry_type in ('renew_included', 'purchase_credit', 'manual_credit', 'expire_lot', 'reverse_lot')
          ) u
          order by u.at desc
          limit lim
        ) e)
  );
end;
$$;

-- ---------------------------------------------------------------- owner reports

-- Contribution per package for purchases confirmed in [p_from, p_to):
-- revenue - estimated fulfilment cost - payment fees. Internal only.
create or replace function public.logos_contribution_report(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'LOGOS: invalid report period';
  end if;
  return jsonb_build_object(
    'from', p_from, 'to', p_to,
    'byPackage', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'packageId', s.package_id, 'kind', s.kind, 'nameAr', k.name_ar, 'nameEn', k.name_en,
               'purchases', s.n, 'units', s.units, 'revenueIqd', s.revenue, 'estimatedCostIqd', s.cost,
               'paymentFeesIqd', s.fees, 'contributionIqd', s.revenue - s.cost - s.fees,
               'marginPct', case when s.revenue > 0 then round((s.revenue - s.cost - s.fees) * 100.0 / s.revenue, 2) end)
               order by s.revenue desc), '[]'::jsonb)
        from (select p.package_id, p.kind, count(*) as n, sum(p.units) as units, sum(p.price_iqd) as revenue,
                     sum(p.estimated_cost_iqd) as cost, sum(p.payment_fee_iqd) as fees
                from public.logos_credit_purchases p
               where p.status = 'confirmed' and p.decided_at >= p_from and p.decided_at < p_to
               group by p.package_id, p.kind) s
        left join public.logos_credit_packages k on k.id = s.package_id),
    'totals', (
      select jsonb_build_object(
               'purchases', count(*), 'revenueIqd', coalesce(sum(p.price_iqd), 0),
               'estimatedCostIqd', coalesce(sum(p.estimated_cost_iqd), 0),
               'paymentFeesIqd', coalesce(sum(p.payment_fee_iqd), 0),
               'contributionIqd', coalesce(sum(p.price_iqd - p.estimated_cost_iqd - p.payment_fee_iqd), 0))
        from public.logos_credit_purchases p
       where p.status = 'confirmed' and p.decided_at >= p_from and p.decided_at < p_to),
    'reversed', (
      select jsonb_build_object('purchases', count(*), 'revenueIqd', coalesce(sum(p.price_iqd), 0))
        from public.logos_credit_purchases p
       where p.status = 'reversed' and p.decided_at >= p_from and p.decided_at < p_to),
    'pending', (
      select jsonb_build_object('purchases', count(*), 'valueIqd', coalesce(sum(p.price_iqd), 0))
        from public.logos_credit_purchases p
       where p.status = 'pending'),
    'unitsUsed', (
      select jsonb_build_object(
               'ai', coalesce(sum(r.charged_units) filter (where r.kind = 'ai'), 0),
               'whatsapp', coalesce(sum(r.charged_units) filter (where r.kind = 'whatsapp'), 0))
        from public.logos_wallet_reservations r
       where r.status = 'settled' and r.closed_at >= p_from and r.closed_at < p_to)
  );
end;
$$;

create or replace function public.logos_list_admin_audit(p_limit integer default 100)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.audit_id, 'at', a.created_at, 'adminId', a.admin_id, 'action', a.action,
           'clinicId', a.clinic_id, 'reason', a.reason, 'details', a.details) order by a.audit_id desc), '[]'::jsonb)
    from (select * from public.logos_admin_audit order by audit_id desc
           limit greatest(1, least(coalesce(p_limit, 100), 500))) a
$$;

-- ---------------------------------------------------------------- access: server (service role) only

do $$
declare
  f text;
begin
  foreach f in array array[
    'logos__require_admin(text, text)',
    'logos__package_json(public.logos_credit_packages, boolean)',
    'logos_list_packages(boolean)',
    'logos_upsert_package(text, text, jsonb)',
    'logos_list_unit_rates()',
    'logos_upsert_unit_rate(text, text, text, text, numeric, numeric)',
    'logos_list_policies()',
    'logos_upsert_policy(text, text, text, text, boolean, integer)',
    'logos_create_purchase(text, text, text, text, text)',
    'logos_attach_payment_reference(text, uuid, text)',
    'logos_confirm_purchase(uuid, text, text, text, bigint)',
    'logos_list_purchases(text, text, integer, boolean)',
    'logos_wallet_history(text, text, timestamptz, integer)',
    'logos_contribution_report(timestamptz, timestamptz)',
    'logos_list_admin_audit(integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'logos_list_packages(boolean)',
    'logos_upsert_package(text, text, jsonb)',
    'logos_list_unit_rates()',
    'logos_upsert_unit_rate(text, text, text, text, numeric, numeric)',
    'logos_list_policies()',
    'logos_upsert_policy(text, text, text, text, boolean, integer)',
    'logos_create_purchase(text, text, text, text, text)',
    'logos_attach_payment_reference(text, uuid, text)',
    'logos_confirm_purchase(uuid, text, text, text, bigint)',
    'logos_list_purchases(text, text, integer, boolean)',
    'logos_wallet_history(text, text, timestamptz, integer)',
    'logos_contribution_report(timestamptz, timestamptz)',
    'logos_list_admin_audit(integer)'
  ] loop
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end;
$$;
