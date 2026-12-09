-- LOGOS patient portal (Phase 4 slice 5, decision PP1).
--
-- Used only by the owner's hosted LOGOS server, with the service key. Clinic
-- computers never connect to these tables: they publish released items to the
-- hosted server, signed with their licence. Row level security is on with no
-- policies, so the anon and authenticated keys can read or write nothing.
--
-- Patients are identified only by a SHA-256 of their phone number; the phone
-- number itself is not stored here.

create table if not exists public.logos_portal_items (
  clinic        text        not null,              -- installation id of the publishing clinic
  item_key      text        not null,              -- e.g. booking:<id>, invoice:<id>, summary:<id>, clinic
  kind          text        not null check (kind in ('clinic', 'booking', 'invoice', 'vaccination_card', 'visit_summary')),
  phone_hash    text        not null,              -- '' for the clinic's own item
  patient_name  text        not null default '',
  patient_ref   text        not null default '',
  item_date     text        not null default '',
  data          jsonb       not null,
  updated_at    timestamptz not null default now(),
  primary key (clinic, item_key)
);
create index if not exists logos_portal_items_phone on public.logos_portal_items (phone_hash);

create table if not exists public.logos_portal_codes (
  phone_hash    text        primary key,
  code_hash     text        not null,
  expires_at    timestamptz not null,
  attempts      integer     not null default 0,
  window_start  timestamptz not null default now(),
  sent_in_window integer    not null default 1
);

create table if not exists public.logos_portal_sessions (
  token_hash    text        primary key,
  phone_hash    text        not null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null
);
create index if not exists logos_portal_sessions_phone on public.logos_portal_sessions (phone_hash);

create table if not exists public.logos_portal_consents (
  phone_hash     text        primary key,
  notice_version text        not null,
  accepted_at    timestamptz not null default now()
);

create table if not exists public.logos_portal_requests (
  id            text        primary key,
  clinic        text        not null,
  phone_hash    text        not null,
  kind          text        not null check (kind in ('book', 'cancel')),
  payload       jsonb       not null,
  status        text        not null default 'pending' check (status in ('pending', 'done', 'rejected')),
  reason        text,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz
);
create index if not exists logos_portal_requests_clinic on public.logos_portal_requests (clinic, status);
create index if not exists logos_portal_requests_phone on public.logos_portal_requests (phone_hash, created_at desc);

alter table public.logos_portal_items    enable row level security;
alter table public.logos_portal_codes    enable row level security;
alter table public.logos_portal_sessions enable row level security;
alter table public.logos_portal_consents enable row level security;
alter table public.logos_portal_requests enable row level security;

revoke all on public.logos_portal_items, public.logos_portal_codes, public.logos_portal_sessions,
  public.logos_portal_consents, public.logos_portal_requests from anon, authenticated;
