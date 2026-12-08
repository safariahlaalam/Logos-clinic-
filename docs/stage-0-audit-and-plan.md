# LOGOS Clinic — Stage 0 audit and technical plan

Date: 2026-12-07. Base commit: `b98e7e8` (main).
Scope: the "Master Unified Development Prompt" (autonomous clinic intelligence ecosystem).
This document is the mandatory Stage 0 deliverable: what exists, what is missing, what must be
decided, and the order of work. No feature code is written in Stage 0. The only code change was
removing AI token counts from the clinic-facing usage panel, which the new rules forbid.

---

## 1. What the repository is today

| Area | Current implementation |
|---|---|
| Framework | Next.js 15.5 (App Router), React 19, TypeScript strict, Tailwind 3 with CSS variables, lucide-react, three.js. No chart library, no test runner, no ESLint config. ~60k lines. |
| Deployment model | **One clinic per installation.** A LAN "station" server holds the clinic; other devices sync over SSE (`/api/local-sync`, `/stream`). `LOGOS_CLINIC_ID` names the clinic. |
| Storage | Versioned JSON documents (`src/lib/persistence/document-store.ts`): local files in `.logos-data/` and/or Supabase tables `logos_documents`, `logos_document_history` (200 back-versions of clinic data), `logos_audit_events`. RLS on, service role only. **No relational schema, no pgvector.** |
| Auth / RBAC | PIN-based station sessions (`lan-auth.ts`). Roles `admin`, `doctor`, `secretary` with a configurable permission policy (`rbac.ts`, 12 actions). Super Admin = vendor owner via `SUPER_ADMIN_MASTER_KEY` on `/super-admin` and `/master-control`. |
| Subscriptions | Commit `d2b9239`: central catalog (`src/lib/subscription/catalog.ts`) with **4 plans** (Basic 60k, Pro 259k, Ultra 399k, Enterprise 799k + 100k per extra doctor), annual = 10 months, 15-day trial, server-side `requireFeature`, monthly AI-request and WhatsApp quotas, AI metering in `ai-provider-router.ts`, owner price editor. |
| Payments | **No payment gateway integration.** The licence screen lists QiCard / ZainCash / direct transfer; the clinic pays manually and the owner issues a licence key. |
| Clinical records | `UnifiedPatient`, `UnifiedAppointment` (has `feeIqd`, no payment/invoice record), `ClinicalEncounterDraft` (history, exam, investigations, diagnosis, prescription items, referral). |
| Clinical safety | `medication-safety-engine.ts` (1.4k lines), `clinical-safety-gate.ts` (1.1k), `clinicalSafetyEngine.ts`, `clinical-calculators.ts`, terminology catalog, `medical-rag.ts` (PubMed / ClinicalTrials.gov / OpenFDA citations with evidence tiers). |
| AI | Provider router (Gemini, Anthropic, OpenAI, Groq) with metering; routes: autocomplete, scribe, copilot, ai-config. Components: `DynamicClinicalCopilot`, `LiveClinicalCopilotWidget`, `LogosRobotMascot3D` (three.js), `MedicalAiChatbot` (**not mounted on any live page**). |
| Pediatrics | WHO LMS growth charts, growth storyteller, milestone explorer, "why this works" explainers, pediatric care tools. |
| Finance | Expenses and staff payroll in the clinic document; `ClinicFinanceAnalyticsModal` computes revenue from appointment fees minus expenses and paid payroll. No invoices, collections, receivables, commissions, refunds or forecasting. |
| WhatsApp | Meta Cloud API (`WHATSAPP_*` env), reminder engine, booking flow, recovery store, webhook. Metered for quota display, not yet billed against a wallet. |
| Import | Commit `b98e7e8`: Legacy Import Center (CSV/TSV/text, XLSX, XLS, ODS, JSON, XML, SpreadsheetML, HTML, vCard, SQL), mapping, preview, duplicates, chunked import, undo. |

## 2. Spec module → status

Legend: **Built** usable now · **Partial** foundation exists, must be extended · **Missing** not started.

| Spec item | Status | Reuse / gap |
|---|---|---|
| §5.1 Plan entitlements, server-enforced | **Partial** | Reuse catalog + `requireFeature`. Feature matrix must be re-cut to the spec's tier rules (see decision D1). |
| §5.2 Per-clinic wallet, LOGOS Units | **Missing** | Current model is a monthly request quota. Needs a ledger (D2). |
| §5.3 Zero-balance cutoff, non-disruption | **Partial** | AI already returns 429 at quota and autocomplete degrades offline. WhatsApp sending not yet gated. |
| §5.4 Top-up packages, receipts, alerts, contribution margin | **Missing** | Blocked on payment verification (D3). |
| §5.5 Reserve–settle–release, idempotency | **Missing** | Requires atomic DB operations (D2). |
| §5.6 Super Admin control room | **Partial** | Pricing editor, licences, audit exist. Missing packages, unit rates, margins, wallet monitor, manual credits, MFA. |
| M1 True net profit, debt, profitability, leakage, forecast, break-even, Digital Twin | **Missing** (basic P&L only) | Needs an invoice/payment/commission data model first; everything else is deterministic math on it. |
| M2 AI Executive Consultant | **Missing** | Depends on M1 data. |
| M3 Copilot 6 states, universal voice, scribe→SOAP, timeline, report reader/OCR, 11-point pre-Rx review | **Partial** | Copilot, scribe, safety engines exist. Missing: unified state model, global voice component, longitudinal timeline, OCR, formal pre-Rx summary. |
| M4 Pediatric workflow | **Partial** | Growth and milestones built. Missing: vaccinations, age-based vital ranges, deterministic weight-based dosing with versioned references. |
| M5 Scheduling, bulk postponement, queue intelligence, inventory | **Partial** | Queue, delay control and postponement exist. Missing: multi-shift/overnight, capacity, smart slots, inventory (none). |
| M6 Retention CRM, WhatsApp center, patient portal | **Partial** | WhatsApp reminders and patient recall exist. Patient portal missing. |
| M7 Branding, Rx templates, AI config center, import | **Partial** | Print studio and branding partial. Import built, but PDF/OCR and DICOM are missing and original creation timestamps are not yet kept. |
| M8 Executive dashboard, market intelligence, offline-first | **Partial** | Offline queue + LAN station exist. Market intelligence needs many opted-in clinics (D5). |
| §3 Orchestrator, 6 agents, memory, pgvector RAG, background workers | **Missing** | Router + RAG exist; no orchestrator, no vector store, no job runner (D4). |
| §6 Design system, shell, charts | **Partial** | Theme variables, light/dark, RTL exist. No chart library; component set not formalised. |

## 3. Problems found during the audit

1. **Fixed now:** the clinic usage panel showed AI input/output token counts and the API sent the token quota. Both removed; the server still records them for owner reporting.
2. Placeholder payment details on the licence screen (sample card number, `9647700000000` support number). Must be replaced with real details or hidden.
3. A hard-coded development owner-key fallback exists; the real key overrides it, but it should be removed before production.
4. `MedicalAiChatbot` is not mounted anywhere (dead code until wired or removed).
5. No automated test runner. The acceptance gate in §7 requires automated tests, so a runner (Vitest) is a Phase 1 prerequisite.
6. Revenue is taken from appointment fees: a booked visit counts as revenue even if never paid. This contradicts §M1 ("never count unpaid invoices as collected cash").

## 4. Decisions needed before building

**Decided 2026-12-07 by the owner:** D1 = keep 4 plans (recommended mapping below).
D2 = wallet ledger in Supabase Postgres. D3 = owner-confirmed top-ups for now, with the design
ready for a gateway later. D4–D6 follow the recommendations unless changed.

**D1. Tier structure.** The spec says "extend the existing 3-tier" BASIC / PRO / PREMIUM. The code now has 4 plans (Basic, Pro, Ultra, Enterprise) from the previous instruction. Options: (a) keep 4 plans and map PREMIUM's features to Ultra + Enterprise; (b) collapse to 3. Recommendation: **(a)** — keep the 4 priced plans, apply the spec's PRO exclusions to Pro, and give Ultra the PREMIUM AI set with Enterprise adding multi-doctor, financial intelligence and market intelligence.

**D2. Where the wallet ledger lives.** Clinic records are JSON documents that can be edited offline; a credit ledger must be atomic, idempotent and never negative across devices. Recommendation: **Postgres tables in the existing Supabase project** (`clinic_wallets`, `wallet_ledger`, `wallet_reservations`, `credit_packages`, `credit_purchases`) with SQL functions `reserve_units`, `settle_reservation`, `release_reservation` running in single transactions with idempotency keys and a `CHECK (balance >= 0)`. AI and WhatsApp are online-only, so requiring the cloud for metering does not hurt offline clinical work. Clinic records stay in the current store for now.

**D3. Payment verification.** The spec forbids crediting from a front-end success message. No gateway is integrated. Options: (a) integrate ZainCash and/or QiCard merchant APIs (needs merchant accounts and credentials from you); (b) interim: clinic submits a purchase → it stays *pending* → the owner confirms receipt of the transfer in the control room (audited, with reason) → the wallet is credited server-side. Recommendation: **build (b) now, design for (a)**.

**D4. Agent orchestration.** LangGraph.js is a large new dependency. Recommendation: a small in-house orchestrator over the existing provider router (typed tools, RBAC guards, confirmation gates, wallet reservation, audit) and pgvector in Supabase for retrieval. Revisit LangGraph only if graphs become complex.

**D5. Market intelligence.** Real Iraqi benchmarks need many opted-in clinics on a shared cloud tenant. Until then the module must show "insufficient data" — no seeded or invented averages.

**D6. External costs to confirm:** Supabase plan with pgvector, ZainCash/QiCard merchant accounts, WhatsApp Business per-conversation pricing for Iraq, AI provider spend, and an OCR engine for scanned PDFs (cloud OCR sends PHI out and needs your authorization; tesseract.js runs locally and is weaker on Arabic).

## 5. Data model additions (backward compatible)

- **Supabase migration `…_logos_wallet_ledger.sql`:** the five tables above plus `wallet_policies` (consumption order, rollover, expiry), `unit_conversion_rates` (owner-only), `admin_audit` (append-only, `admin_id`, `reason`, `clinic_id`). RLS on, service role only.
- **Clinic document (optional fields, no data rewrite):** `invoices[]` (lines, discount, total, status), `payments[]` (amount, method, invoice link, refund flag), `doctorCommissionRules[]`, `services[]` (price, direct material cost), `inventoryItems[]` / `inventoryMovements[]`, `vaccinations` on pediatric profile, `originalCreatedAt` on imported patients.
- **Later (Phase 3):** `clinic_memory` and `knowledge_chunks` with `vector` columns, scoped by `clinic_id`.

## 6. Build order (each slice ships working, tested, with no mock data)

**Phase 1** (in this order):
1. **Done.** Test runner (Vitest) + wallet ledger migration + reserve/settle/release functions + concurrency tests.
2. **Done.** Wire AI routes and WhatsApp sending through reservations; zero-balance cutoff UI; 80/90/100% alerts.
3. **Done** (needs migration 20261208000000_logos_wallet_admin.sql). "Usage & Credits" page (LOGOS Units only) + owner package/rate/margin/policy editor + pending-purchase confirmation + receipts + contribution report.
4. **Done.** Invoices and payments in the clinic document ("Billing & Payments" section: invoices with sequential INV numbers, payments and refunds with RCPT receipts, void with reason, printable invoice and day sheet); revenue now counts *collected* payments by payment date; receivables with aging; unbilled completed visits. Reception can invoice and take payments; refunds and voids need finance permission; billing is never queued offline.
5. **Done.** "Profit & Forecast" section: cash-basis net profit (payments split across invoice lines; direct costs copied from the price list at issue; date-versioned doctor commission rules), profitability by service / type / doctor, commission statements, eight revenue-leak checks, 30/60/90-day forecast by weekday with a range and confidence, monthly break-even, and a Digital Twin what-if model whose lever effects add up. Every figure drills down to payments, invoices or expenses. Forecast, break-even and the Twin need 14 days of history. Reception never sees costs or commissions.
6. **Done.** Clinic letterhead in the shared clinic document (doctor name and title in Arabic and English, licence, phones, address, header colour, footer note, logo, stamp, signature; images shrunk in the browser and checked on the server: PNG/JPEG/WebP only, file signature, size cap, no SVG). Printouts use it, with a switch for pre-printed letterhead paper. Clinic-wide templates are stored on the server: saving a visit keeps its medicines and orders as a prescription template, and templates kept in one browser move to the server once. The clinic's own AI switches (per feature, plus reception access to autocomplete only) are enforced by the AI routes; no provider names are shown. `update_settings` accepts only known fields. Import: a registration-date column keeps each patient's original date, and PDF/DICOM files are indexed on the patient file (original date, title, pages, modality, body part, SHA-256; the file itself is not stored), with automatic patient matching, duplicate skipping and undo. Reception never receives templates or the document index.
7. **Done.** Design-system pass. Shared building blocks (src/components/ui/primitives.tsx: page header, stat card with the value in ink and its state shown as icon plus text, segmented tabs, meter, status pill, empty state) and in-house SVG charts with no new package (src/components/ui/charts.tsx: grouped columns, line with forecast range, ranked bars that can go negative; each has a legend for 2+ series, a hover and keyboard tooltip, a table view and a no-data state). Chart colours are theme tokens checked for colour-blind separation in both light and dark. Time axes run left to right in both languages; titles, legends and tables follow the page direction. Applied to the finance overview, Profit & Forecast (new weekly actual-vs-forecast chart), billing figures and usage meters. Fixed status colours on app screens were replaced with theme tokens (printouts on white paper and the deliberately colourful paediatric/anatomy illustrations are unchanged).

**Phase 2** (in this order; written 2026-12-08 after reviewing the code):

Today there are two booking systems: appointments in the clinic document (`register_and_book`, no schedule, time defaults to "now") and an older WhatsApp booking engine with its own queue and settings (`booking-engine.ts`, one start time, no closures). Phase 2 makes the clinic document the single source and gives it a real schedule.

1. **Done.** **Clinic schedule and free slots.** In the clinic document: a weekly plan with several shifts per day (a shift may run past midnight), slot length and patient capacity per shift, closures (holidays, travel) and one-off extra shifts. A pure scheduling library answers "which shifts are on this day" (including an overnight shift that started the day before), "is this booking allowed" (closed, outside a shift, shift full, slot taken: each with a reason code) and "next free slots". Booking is checked on the server when a schedule exists; clinics without one keep today's walk-in behaviour. Reception sees the next free slots when booking; the doctor edits the schedule in Settings. Built as `src/lib/scheduling/schedule.ts` (pure, tested) and the `update_schedule` action; slot bookings start as *scheduled* (no arrival time until check-in), the live queue and reception counters show today only (an overnight shift counts as the day it started, including queue numbers), and reception is told about unfinished bookings from earlier days instead of hiding them.
2. **Done.** **Bulk postponement.** Pick a day, a shift, a time range (it may run past midnight) or the bookings left open from earlier days; preview where every affected appointment moves (next free slots in order, or a chosen day; without a schedule each keeps its time), with a required reason; apply as one batch. The server checks the plan again and refuses it whole if anything changed meanwhile. Moved bookings become *scheduled* with new queue numbers and show where they came from. The last 20 batches can be undone; a booking that was checked in or whose old slot was taken stays where it is. Patients can be told over WhatsApp through the existing notice path (consent enforced, wallet charged per message, no duplicates). Built as `src/lib/scheduling/postpone.ts` (pure, tested), store `applyPostponement` / `undoPostponement` and the reception dialog `BulkPostponeDialog`.
3. **Done.** **Queue intelligence.** Each appointment now records when a slot was booked and when the consultation started and finished, and reception can mark a booking *No-show* (which frees the slot). From that history, in `src/lib/scheduling/queue-insights.ts` (pure, tested): usual consultation length per visit type (median and 80th percentile of the last 200, forgotten visits over 3 h left out; at least 5 visits), a live wait estimate for each checked-in patient (time left in the room, then each patient in turn, never before a booked slot; falls back to all visits, the slot length, then 15 minutes, and says which), no-show rates overall, by how far ahead the slot was booked and per patient (booked slots only; earlier-day bookings never checked in or marked count as missed and are reported), a badge on patients who missed at least 2 and a third of their bookings, and per shift for the next 7 days the expected no-shows and a cautious number of extra bookings (rounded down, at most a tenth of capacity, only once a shift is full). Below the minimum history each figure says so. Shown in reception as a "Queue insights" panel and on the queue rows. The status update now accepts only known statuses.
4. **Done.** **Inventory.** Items (category, counting unit, low-stock level, expiry warning), batches (lot, expiry, unit cost, supplier) and an append-only movement log: receive, use, waste, count correction (with a reason) and return. Stock leaves the batch that expires first (then the oldest received) — safer than plain FIFO for medicines — and patient use never takes expired stock; value is the cost of the batches actually on the shelf. A price-list service can list the items it uses per unit billed: issuing the invoice takes them out, voiding it puts them back in the same batches, and billing is never blocked (missing stock is recorded as a shortfall and alerted). Alerts: expired, out of stock, shortfall, expiring soon, low stock. Reception sees stock and records use and waste; items, deliveries, corrections and service links need manage_finances; costs need view_finances. Built as `src/lib/inventory/inventory.ts` (pure, tested), four store actions and the Inventory screen.
5. **Done.** **Retention.** A "Patient recall" section lists who to contact today, one row per patient with the most important reason: a follow-up date that is due (shown a few days early), a chronic condition whose clinic-set interval has passed since the last visit (matched against the conditions in the patient file), or no visit for a long time (365 days by default, can be turned off). Patients with an upcoming booking or who asked not to be contacted are never listed; a new visit starts a fresh cycle. Each call is recorded (no answer, spoke, booked, declined, do not contact): "no answer" and "spoke" hide the row for a few days, "booked" and "declined" close that recall, "do not contact" removes the patient until staff allow contact again. A WhatsApp recall message goes through the existing consent-checked sending path; when automatic sending is not set up, staff open it in their own WhatsApp and it counts as an attempt. Doctors and reception set follow-up dates; only doctors and administrators edit the rules; the doctor's follow-up note is hidden from reception unless it may read clinical records. Built as `src/lib/retention/recall.ts` (pure, tested), store actions `set_recall_rules`, `set_follow_up`, `record_recall_contact`, `allow_recall_contact`, and `RecallPanel`.
6. **WhatsApp centre on the wallet.** One outbox: reminders, postponement notices and recalls all reserve wallet units, settle when the provider accepts, release on failure; message templates; delivery status from the webhook; opt-out. The old booking engine's settings move onto the clinic schedule.
**Phase 3:** orchestrator and agents, pgvector memory/RAG, proactive workers, executive consultant, universal voice, scribe→SOAP, copilot states, timeline, report reader, 11-point pre-Rx review, pediatric dosing and vaccinations.
**Phase 4:** executive dashboard, patient portal, offline sync hardening, market intelligence, owner telemetry.

## 7. What "done" means for each slice

- Typecheck clean, automated tests for the slice's invariants (for slice 1: no overspend under parallel reservations, idempotent settle, expired-reservation recovery, non-negative balance).
- Live test on a backup of real data with restore and verification afterwards.
- No provider names, token counts or internal costs in any clinic-facing response (checked by a test over API payloads).
- Committed locally; pushed only with your approval.
