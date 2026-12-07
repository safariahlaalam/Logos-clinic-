# Subscription, Usage, Financial Intelligence & Master Control: implementation plan

## Audit (what exists today)

| Area | Found | Gap |
|---|---|---|
| Plans | `SUBSCRIPTION_PLANS_CATALOG` + `SUBSCRIPTION_PLANS` in `src/types/logos.ts`, ids `starter / pro / pro_ai / enterprise` | Old prices (70k/250k/350k/600k), 20% yearly discount, two duplicated tables, no feature list per plan |
| Gating | Tier only **displayed** (master-control, super-admin) | No feature is gated by plan, client or server |
| License | `/api/license`: HMAC-signed keys, env allowlist, owner-issued keys; state in `data/license-state.json`; httpOnly signed cookie | No trial; key generator in `super-admin-store` uses `Math.random` |
| AI | All AI calls go through `executeAiTask` (`ai-provider-router.ts`); routes: autocomplete, scribe, copilot; each checks RBAC | No plan check, no token/request metering, failures not counted |
| Chatbot | `MedicalAiChatbot.tsx` mounted only in the orphaned `ConsultationWorkspace` | No backend route of its own |
| WhatsApp | `whatsapp-reminder-engine.ts` sends via Meta Graph | Not counted against a plan quota |
| Finance | `ClinicFinanceAnalyticsModal` (rule-based dashboard) | No AI consultant; `financial_consultant` AI task exists but unused |
| Super admin | `/super-admin` page + API guarded by `SUPER_ADMIN_MASTER_KEY` header (dev fallback in non-production) | No MFA, no per-admin accounts, no pricing/quota editor |
| Tenancy | One clinic per installation (LAN store); cloud mirror per clinic | True multi-tenant SaaS needs the Supabase backend with `tenant_id` + RLS |
| Legacy import | Only an old-localStorage finance import | No patient import center |

## Plan mapping (existing ids are kept so issued licenses keep working)

| Plan | id | Monthly IQD | Annual (10×) |
|---|---|---|---|
| Basic | `starter` | 60,000 | 600,000 |
| Pro | `pro` | 259,000 | 2,590,000 |
| Ultra | `pro_ai` | 399,000 | 3,990,000 |
| Enterprise Premium | `enterprise` | 799,000 incl. 5 doctors, +100,000 per extra doctor | monthly × 10 |

15-day free trial: Ultra features with a small AI/WhatsApp allowance, once per installation.

## Phases

1. **Done in this change:** central catalog (`src/lib/subscription/catalog.ts`): features registry, eligible plans, quotas, pricing with annual free months, Enterprise doctor pricing, trial. Server entitlement + quota checks on every AI route, AI metering (requests, input/output tokens, model, provider, failures) per month. Settings > Subscription & Usage. Super Admin pricing/quota editor (no code change needed to reprice). Trial start in the activation screen. Cryptographic license key generation.
2. **Legacy import center:** CSV / Excel / JSON / vCard / old-system exports; column auto-mapping (Arabic + English headers), preview, duplicate detection, chunked import, undo.
3. **WhatsApp metering** inside the reminder engine + usage alerts to clinic admins.
4. **Enterprise Financial Intelligence:** dashboard + AI Financial Consultant on real clinic data only; missing data reported, never invented; Iraqi market benchmarks only from verified sources entered by the owner.
5. **Master Control Room hardening:** owner accounts with TOTP MFA, one-time bootstrap credential, credential rotation, audited clinic context switching (read-only by default, reason required).
6. **Multi-tenant SaaS:** Supabase schema with `tenant_id` on every table, RLS policies, tenant-scoped AI context and reports; migrations.
7. **Tests:** four test tenants (one per plan) covering the matrix in the brief.
