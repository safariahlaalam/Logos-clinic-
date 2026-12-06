-- LOGOS Clinic: server-side document storage
--
-- Each LOGOS store (clinic records, WhatsApp reminders, AI settings, licences,
-- anatomy annotations, ...) is saved as one versioned JSON document.
-- Only the server (service role) may read or write these tables: row level
-- security is enabled with no policies, and anon/authenticated have no grants.
--
-- Safe to run more than once.

create table if not exists public.logos_documents (
  id          text primary key,
  data        jsonb       not null,
  version     bigint      not null default 1,
  updated_at  timestamptz not null default now()
);

-- Previous versions, written automatically before every overwrite (backups).
create table if not exists public.logos_document_history (
  history_id  bigserial   primary key,
  id          text        not null,
  version     bigint      not null,
  data        jsonb       not null,
  saved_at    timestamptz not null,
  archived_at timestamptz not null default now()
);
create index if not exists logos_document_history_id_version_idx
  on public.logos_document_history (id, version desc);

-- Append-only audit trail (e.g. anatomy scene saves/deletes).
create table if not exists public.logos_audit_events (
  event_id    bigserial   primary key,
  stream      text        not null,
  event       jsonb       not null,
  created_at  timestamptz not null default now()
);
create index if not exists logos_audit_events_stream_idx
  on public.logos_audit_events (stream, created_at desc);

alter table public.logos_documents        enable row level security;
alter table public.logos_document_history enable row level security;
alter table public.logos_audit_events     enable row level security;

revoke all on public.logos_documents        from anon, authenticated;
revoke all on public.logos_document_history from anon, authenticated;
revoke all on public.logos_audit_events     from anon, authenticated;
revoke all on sequence public.logos_document_history_history_id_seq from anon, authenticated;
revoke all on sequence public.logos_audit_events_event_id_seq       from anon, authenticated;

grant select, insert, update on public.logos_documents        to service_role;
grant select, insert, delete on public.logos_document_history to service_role;
grant select, insert         on public.logos_audit_events     to service_role;
grant usage on sequence public.logos_document_history_history_id_seq to service_role;
grant usage on sequence public.logos_audit_events_event_id_seq       to service_role;

-- Saves a document only if its stored version equals p_expected_version
-- (0 = the document must not exist yet). Returns the new version, or NULL if
-- another session saved first. The replaced version is archived, keeping the
-- newest p_keep_history versions per document.
create or replace function public.logos_save_document(
  p_id               text,
  p_data             jsonb,
  p_expected_version bigint,
  p_keep_history     integer default 50
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  current_row public.logos_documents%rowtype;
  new_version bigint;
begin
  select * into current_row
    from public.logos_documents
   where id = p_id
   for update;

  if not found then
    if coalesce(p_expected_version, 0) <> 0 then
      return null;
    end if;
    insert into public.logos_documents (id, data, version)
         values (p_id, p_data, 1)
    on conflict (id) do nothing;
    if not found then
      return null;
    end if;
    return 1;
  end if;

  if current_row.version <> p_expected_version then
    return null;
  end if;

  insert into public.logos_document_history (id, version, data, saved_at)
       values (current_row.id, current_row.version, current_row.data, current_row.updated_at);

  new_version := current_row.version + 1;

  update public.logos_documents
     set data = p_data,
         version = new_version,
         updated_at = now()
   where id = p_id;

  delete from public.logos_document_history
   where id = p_id
     and version <= new_version - 1 - greatest(coalesce(p_keep_history, 50), 1);

  return new_version;
end;
$$;

revoke all on function public.logos_save_document(text, jsonb, bigint, integer) from public, anon, authenticated;
grant execute on function public.logos_save_document(text, jsonb, bigint, integer) to service_role;

-- Cloud backup from a clinic PC ("local first"). The PC is the only writer of
-- its documents, so its latest copy always wins. Identical content is not
-- re-archived, which makes re-sending after a restart cheap.
create or replace function public.logos_mirror_document(
  p_id           text,
  p_data         jsonb,
  p_keep_history integer default 50
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  current_row public.logos_documents%rowtype;
  new_version bigint;
begin
  select * into current_row
    from public.logos_documents
   where id = p_id
   for update;

  if not found then
    insert into public.logos_documents (id, data, version)
         values (p_id, p_data, 1)
    on conflict (id) do nothing;
    if found then
      return 1;
    end if;
    select * into current_row
      from public.logos_documents
     where id = p_id
     for update;
  end if;

  if current_row.data = p_data then
    return current_row.version;
  end if;

  insert into public.logos_document_history (id, version, data, saved_at)
       values (current_row.id, current_row.version, current_row.data, current_row.updated_at);

  new_version := current_row.version + 1;

  update public.logos_documents
     set data = p_data,
         version = new_version,
         updated_at = now()
   where id = p_id;

  delete from public.logos_document_history
   where id = p_id
     and version <= new_version - 1 - greatest(coalesce(p_keep_history, 50), 1);

  return new_version;
end;
$$;

revoke all on function public.logos_mirror_document(text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.logos_mirror_document(text, jsonb, integer) to service_role;
