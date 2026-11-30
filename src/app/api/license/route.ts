// src/app/api/license/route.ts
import { NextRequest, NextResponse } from "next/server";
import {
  SubscriptionTier,
  calculatePlanQuotas,
  calculateSubscriptionPrice,
} from "@/types/logos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LicenseStatus = "active" | "read_only" | "expired" | "wiped";

interface BoundDevice {
  deviceId: string;
  fingerprint: string;
  platform: string;
  boundAt: string;
  lastSeenAt: string;
}

export interface ServerLicenseRecord {
  licenseKey: string;
  clinicName: string;
  doctorName: string;
  phone: string;
  specialtyId: string;
  tier: SubscriptionTier;
  doctorsCount: number;
  status: LicenseStatus;
  expiresAt: string;
  createdAt: string;
  googleMapsUrl?: string;
  voiceMinutesUsed: number;
  whatsappSentUsed: number;
  boundDevices: BoundDevice[];
}

export interface PaymentRequestRecord {
  id: string;
  clinicName: string;
  doctorName: string;
  phone: string;
  specialtyId: string;
  tier: SubscriptionTier;
  doctorsCount: number;
  billingCycle: "monthly" | "yearly";
  amountIqd: number;
  receiptNote: string;
  status: "pending" | "approved" | "rejected";
  generatedLicenseKey?: string;
  createdAt: string;
}

// مخزن احتياطي في الذاكرة لضمان عمل النظام فوراً حتى قبل ربط مفاتيح Supabase
const globalStore = globalThis as unknown as {
  __logosLicenses?: Map<string, ServerLicenseRecord>;
  __logosPaymentRequests?: Map<string, PaymentRequestRecord>;
};

function getMemoryLicenses(): Map<string, ServerLicenseRecord> {
  if (!globalStore.__logosLicenses) {
    const map = new Map<string, ServerLicenseRecord>();
    const oneYearFromNow = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

    // مفتاح تجريبي للباقة الذكية (Logos Intelligence)
    map.set("LOGOS-PRO-2026", {
      licenseKey: "LOGOS-PRO-2026",
      clinicName: "عيادة Logos النموذجية",
      doctorName: "د. أحمد العبيدي",
      phone: "07700000000",
      specialtyId: "internal_general",
      tier: "pro_ai",
      doctorsCount: 1,
      status: "active",
      expiresAt: oneYearFromNow,
      createdAt: new Date().toISOString(),
      googleMapsUrl: "https://g.page/r/logos-clinic-review",
      voiceMinutesUsed: 0,
      whatsappSentUsed: 0,
      boundDevices: [],
    });

    // مفتاح تجريبي لباقة الأساس (Logos Core)
    map.set("LOGOS-CORE-2026", {
      licenseKey: "LOGOS-CORE-2026",
      clinicName: "عيادة الأساس الطبية",
      doctorName: "د. سارة الكاظمي",
      phone: "07800000000",
      specialtyId: "dental_general",
      tier: "starter",
      doctorsCount: 1,
      status: "active",
      expiresAt: oneYearFromNow,
      createdAt: new Date().toISOString(),
      voiceMinutesUsed: 0,
      whatsappSentUsed: 0,
      boundDevices: [],
    });

    globalStore.__logosLicenses = map;
  }
  return globalStore.__logosLicenses;
}

function getMemoryRequests(): Map<string, PaymentRequestRecord> {
  if (!globalStore.__logosPaymentRequests) {
    globalStore.__logosPaymentRequests = new Map<string, PaymentRequestRecord>();
  }
  return globalStore.__logosPaymentRequests;
}

// ============================================================================
// طبقة الاتصال الآمن بـ Supabase REST API (تعمل تلقائياً عند توفر المفاتيح)
// ============================================================================

function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !serviceKey) return null;
  return { url: url.replace(/\/$/, ""), serviceKey };
}

async function supabaseFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        ...(options.headers || {}),
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function findLicenseByKey(rawKey: string): Promise<ServerLicenseRecord | null> {
  const key = rawKey.trim().toUpperCase();
  if (!key) return null;

  // 1. محاولة القراءة من Supabase أولاً
  const rows = await supabaseFetch<Array<Record<string, unknown>>>(
    `logos_licenses?license_key=eq.${encodeURIComponent(key)}&limit=1`
  );

  if (Array.isArray(rows) && rows.length > 0) {
    const r = rows[0];
    const mapped: ServerLicenseRecord = {
      licenseKey: String(r.license_key || key),
      clinicName: String(r.clinic_name || "عيادة طبية"),
      doctorName: String(r.doctor_name || "الطبيب"),
      phone: String(r.phone || ""),
      specialtyId: String(r.specialty_id || "internal_general"),
      tier: (r.tier as SubscriptionTier) || "pro_ai",
      doctorsCount: Number(r.doctors_count) || 1,
      status: (r.status as LicenseStatus) || "active",
      expiresAt: String(r.expires_at || new Date(Date.now() + 30 * 86400000).toISOString()),
      createdAt: String(r.created_at || new Date().toISOString()),
      googleMapsUrl: r.google_maps_url ? String(r.google_maps_url) : undefined,
      voiceMinutesUsed: Number(r.voice_minutes_used) || 0,
      whatsappSentUsed: Number(r.whatsapp_sent_used) || 0,
      boundDevices: Array.isArray(r.bound_devices) ? (r.bound_devices as BoundDevice[]) : [],
    };
    getMemoryLicenses().set(key, mapped);
    return mapped;
  }

  // 2. القراءة من المخزن المحلي الاحتياطي
  return getMemoryLicenses().get(key) || null;
}

async function persistLicense(record: ServerLicenseRecord): Promise<void> {
  const key = record.licenseKey.trim().toUpperCase();
  record.licenseKey = key;
  getMemoryLicenses().set(key, record);

  await supabaseFetch("logos_licenses?on_conflict=license_key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      license_key: record.licenseKey,
      clinic_name: record.clinicName,
      doctor_name: record.doctorName,
      phone: record.phone,
      specialty_id: record.specialtyId,
      tier: record.tier,
      doctors_count: record.doctorsCount,
      status: record.status,
      expires_at: record.expiresAt,
      google_maps_url: record.googleMapsUrl || null,
      voice_minutes_used: record.voiceMinutesUsed,
      whatsapp_sent_used: record.whatsappSentUsed,
      bound_devices: record.boundDevices,
    }),
  });
}

async function persistPaymentRequest(reqItem: PaymentRequestRecord): Promise<void> {
  getMemoryRequests().set(reqItem.id, reqItem);

  await supabaseFetch("logos_payment_requests?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: reqItem.id,
      clinic_name: reqItem.clinicName,
      doctor_name: reqItem.doctorName,
      phone: reqItem.phone,
      specialty_id: reqItem.specialtyId,
      tier: reqItem.tier,
      doctors_count: reqItem.doctorsCount,
      billing_cycle: reqItem.billingCycle,
      amount_iqd: reqItem.amountIqd,
      receipt_note: reqItem.receiptNote,
      status: reqItem.status,
      generated_license_key: reqItem.generatedLicenseKey || null,
      created_at: reqItem.createdAt,
    }),
  });
}

function generateLicenseKey(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const block = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `LOGOS-${block()}-${block()}`;
}

function verifyAdminSecret(secret: unknown): boolean {
  const configured = process.env.MASTER_CONTROL_SECRET?.trim() || "LOGOS-MASTER-7788";
  return typeof secret === "string" && secret.trim() === configured;
}

// ============================================================================
// معالج الطلبات الرئيسي (POST /api/license)
// ============================================================================

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string") {
      return NextResponse.json(
        { valid: false, error: "طلب غير صالح." },
        { status: 400 }
      );
    }

    const action = body.action;

    // ------------------------------------------------------------------------
    // 1. التفعيل أو الفحص الدوري للترخيص (activate / verify)
    // ------------------------------------------------------------------------
    if (action === "activate" || action === "verify") {
      const rawKey = typeof body.licenseKey === "string" ? body.licenseKey.trim().toUpperCase() : "";
      if (!rawKey) {
        return NextResponse.json(
          { valid: false, error: "يرجى إدخال رمز التفعيل." },
          { status: 400 }
        );
      }

      const license = await findLicenseByKey(rawKey);
      if (!license) {
        return NextResponse.json(
          {
            valid: false,
            error: "رمز التفعيل غير صحيح أو غير مسجل في النظام.",
          },
          { status: 404 }
        );
      }

      // فحص أمر المسح الفوري عن بُعد (Remote Wipe)
      if (license.status === "wiped") {
        return NextResponse.json({
          valid: false,
          status: "wiped",
          error: "تم إيقاف هذا الترخيص ومسح بياناته من الإدارة المركزية.",
        });
      }

      // فحص انتهاء الصلاحية الزمني
      const expiryMs = Date.parse(license.expiresAt);
      if (!Number.isNaN(expiryMs) && Date.now() > expiryMs && license.status === "active") {
        license.status = "expired";
        await persistLicense(license);
      }

      if (license.status === "read_only" || license.status === "expired") {
        return NextResponse.json({
          valid: false,
          status: license.status,
          license,
          error:
            license.status === "read_only"
              ? "الاشتراك مجمّد مؤقتاً (وضع القراءة فقط). يرجى التواصل لتجديد الاشتراك."
              : "انتهت صلاحية الاشتراك. يرجى التجديد لإعادة التفعيل.",
        });
      }

      // قفل الأجهزة (Device Fingerprinting Limit)
      const deviceObj =
        body.device && typeof body.device === "object"
          ? (body.device as Record<string, unknown>)
          : {};
      const deviceId =
        typeof deviceObj.deviceId === "string" && deviceObj.deviceId
          ? deviceObj.deviceId
          : "UNKNOWN-DEVICE";
      const fingerprint =
        typeof deviceObj.fingerprint === "string" ? deviceObj.fingerprint : "00000000";
      const platform =
        typeof deviceObj.platform === "string" ? deviceObj.platform : "web";

      const quotas = calculatePlanQuotas(license.tier, license.doctorsCount);
      const nowIso = new Date().toISOString();

      const existingIdx = license.boundDevices.findIndex(
        (d) => d.deviceId === deviceId || (fingerprint !== "00000000" && d.fingerprint === fingerprint)
      );

      if (existingIdx !== -1) {
        license.boundDevices[existingIdx] = {
          ...license.boundDevices[existingIdx],
          deviceId,
          lastSeenAt: nowIso,
        };
        await persistLicense(license);
      } else {
        if (license.boundDevices.length >= quotas.maxDevices) {
          return NextResponse.json(
            {
              valid: false,
              status: "device_limit_exceeded",
              error: `تم الوصول للحد الأقصى من الأجهزة المسموحة (${quotas.maxDevices} أجهزة) لهذا الرمز. تواصل مع الدعم لتحرير جهاز قديم.`,
            },
            { status: 403 }
          );
        }

        license.boundDevices.push({
          deviceId,
          fingerprint,
          platform,
          boundAt: nowIso,
          lastSeenAt: nowIso,
        });
        await persistLicense(license);
      }

      return NextResponse.json({
        valid: true,
        status: license.status,
        license: {
          licenseKey: license.licenseKey,
          clinicName: license.clinicName,
          doctorName: license.doctorName,
          specialtyId: license.specialtyId,
          tier: license.tier,
          doctorsCount: license.doctorsCount,
          status: license.status,
          expiresAt: license.expiresAt,
          googleMapsUrl: license.googleMapsUrl,
          voiceMinutesUsed: license.voiceMinutesUsed,
          whatsappSentUsed: license.whatsappSentUsed,
          maxDevices: quotas.maxDevices,
          boundDevicesCount: license.boundDevices.length,
        },
      });
    }

    // ------------------------------------------------------------------------
    // 2. تسجيل طلب اشتراك ودفع عبر كي كارد (Qi Card / SuperQi)
    // ------------------------------------------------------------------------
    if (action === "request_payment") {
      const clinicName = String(body.clinicName || "").trim();
      const doctorName = String(body.doctorName || "").trim();
      const phone = String(body.phone || "").trim();
      const specialtyId = String(body.specialtyId || "internal_general").trim();
      const tier = (["starter", "pro_ai", "polyclinic"].includes(String(body.tier))
        ? String(body.tier)
        : "pro_ai") as SubscriptionTier;
      const doctorsCount = Math.max(1, Math.min(50, Number(body.doctorsCount) || 1));
      const billingCycle = body.billingCycle === "yearly" ? "yearly" : "monthly";
      const receiptNote = String(body.receiptNote || "").trim();

      if (!clinicName || !doctorName || !phone) {
        return NextResponse.json(
          { ok: false, error: "يرجى ملء اسم العيادة واسم الطبيب ورقم الهاتف." },
          { status: 400 }
        );
      }

      const pricing = calculateSubscriptionPrice(tier, doctorsCount);
      const amountIqd =
        billingCycle === "yearly" ? pricing.yearlyIqd : pricing.monthlyIqd;

      const requestId = `REQ-${Date.now().toString(36).toUpperCase()}`;
      const record: PaymentRequestRecord = {
        id: requestId,
        clinicName,
        doctorName,
        phone,
        specialtyId,
        tier,
        doctorsCount: pricing.effectiveDoctors,
        billingCycle,
        amountIqd,
        receiptNote,
        status: "pending",
        createdAt: new Date().toISOString(),
      };

      await persistPaymentRequest(record);

      return NextResponse.json({
        ok: true,
        request: record,
        developerQiCard: {
          cardNumber: process.env.DEVELOPER_QI_CARD_NUMBER || "7114-XXXX-XXXX-9021",
          holderName: process.env.DEVELOPER_QI_CARD_HOLDER || "Logos Clinic Iraq",
          supportWhatsApp: process.env.DEVELOPER_WHATSAPP || "9647700000000",
        },
      });
    }

    // ------------------------------------------------------------------------
    // 3. تحديث استهلاك الحصص الشهرية (Voice / WhatsApp)
    // ------------------------------------------------------------------------
    if (action === "increment_quota") {
      const rawKey = typeof body.licenseKey === "string" ? body.licenseKey.trim().toUpperCase() : "";
      const license = await findLicenseByKey(rawKey);
      if (!license) {
        return NextResponse.json({ ok: false }, { status: 404 });
      }
      const voiceDelta = Math.max(0, Number(body.voiceMinutesDelta) || 0);
      const waDelta = Math.max(0, Number(body.whatsappSentDelta) || 0);
      license.voiceMinutesUsed += voiceDelta;
      license.whatsappSentUsed += waDelta;
      await persistLicense(license);
      return NextResponse.json({ ok: true });
    }

    // ------------------------------------------------------------------------
    // 4. أوامر غرفة تحكم المطور على الآيفون (/master-control)
    // ------------------------------------------------------------------------
    if (action.startsWith("admin_")) {
      if (!verifyAdminSecret(body.adminSecret)) {
        return NextResponse.json(
          { ok: false, error: "رمز الدخول السري لغرفة التحكم غير صحيح." },
          { status: 401 }
        );
      }

      if (action === "admin_list") {
        // مزامنة القائمة من Supabase إن وجدت
        const dbLicenses = await supabaseFetch<Array<Record<string, unknown>>>(
          "logos_licenses?order=created_at.desc&limit=100"
        );
        if (Array.isArray(dbLicenses)) {
          for (const r of dbLicenses) {
            const k = String(r.license_key || "").toUpperCase();
            if (k) {
              getMemoryLicenses().set(k, {
                licenseKey: k,
                clinicName: String(r.clinic_name || ""),
                doctorName: String(r.doctor_name || ""),
                phone: String(r.phone || ""),
                specialtyId: String(r.specialty_id || "internal_general"),
                tier: (r.tier as SubscriptionTier) || "pro_ai",
                doctorsCount: Number(r.doctors_count) || 1,
                status: (r.status as LicenseStatus) || "active",
                expiresAt: String(r.expires_at || ""),
                createdAt: String(r.created_at || ""),
                googleMapsUrl: r.google_maps_url ? String(r.google_maps_url) : undefined,
                voiceMinutesUsed: Number(r.voice_minutes_used) || 0,
                whatsappSentUsed: Number(r.whatsapp_sent_used) || 0,
                boundDevices: Array.isArray(r.bound_devices)
                  ? (r.bound_devices as BoundDevice[])
                  : [],
              });
            }
          }
        }

        const dbRequests = await supabaseFetch<Array<Record<string, unknown>>>(
          "logos_payment_requests?order=created_at.desc&limit=100"
        );
        if (Array.isArray(dbRequests)) {
          for (const r of dbRequests) {
            const id = String(r.id || "");
            if (id) {
              getMemoryRequests().set(id, {
                id,
                clinicName: String(r.clinic_name || ""),
                doctorName: String(r.doctor_name || ""),
                phone: String(r.phone || ""),
                specialtyId: String(r.specialty_id || "internal_general"),
                tier: (r.tier as SubscriptionTier) || "pro_ai",
                doctorsCount: Number(r.doctors_count) || 1,
                billingCycle: r.billing_cycle === "yearly" ? "yearly" : "monthly",
                amountIqd: Number(r.amount_iqd) || 0,
                receiptNote: String(r.receipt_note || ""),
                status: (r.status as "pending" | "approved" | "rejected") || "pending",
                generatedLicenseKey: r.generated_license_key
                  ? String(r.generated_license_key)
                  : undefined,
                createdAt: String(r.created_at || ""),
              });
            }
          }
        }

        return NextResponse.json({
          ok: true,
          licenses: Array.from(getMemoryLicenses().values()),
          paymentRequests: Array.from(getMemoryRequests().values()),
        });
      }

      if (action === "admin_create_license") {
        const clinicName = String(body.clinicName || "عيادة جديدة").trim();
        const doctorName = String(body.doctorName || "الطبيب").trim();
        const phone = String(body.phone || "").trim();
        const specialtyId = String(body.specialtyId || "internal_general").trim();
        const tier = (["starter", "pro_ai", "polyclinic"].includes(String(body.tier))
          ? String(body.tier)
          : "pro_ai") as SubscriptionTier;
        const doctorsCount = Math.max(1, Number(body.doctorsCount) || 1);
        const days = Math.max(1, Number(body.durationDays) || 30);
        const googleMapsUrl = String(body.googleMapsUrl || "").trim() || undefined;

        const newKey = generateLicenseKey();
        const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

        const created: ServerLicenseRecord = {
          licenseKey: newKey,
          clinicName,
          doctorName,
          phone,
          specialtyId,
          tier,
          doctorsCount,
          status: "active",
          expiresAt,
          createdAt: new Date().toISOString(),
          googleMapsUrl,
          voiceMinutesUsed: 0,
          whatsappSentUsed: 0,
          boundDevices: [],
        };

        await persistLicense(created);
        return NextResponse.json({ ok: true, license: created });
      }

      if (action === "admin_approve_request") {
        const requestId = String(body.requestId || "").trim();
        const reqRecord = getMemoryRequests().get(requestId);
        if (!reqRecord) {
          return NextResponse.json(
            { ok: false, error: "طلب الدفع غير موجود." },
            { status: 404 }
          );
        }

        const newKey = generateLicenseKey();
        const days = reqRecord.billingCycle === "yearly" ? 365 : 30;
        const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

        const created: ServerLicenseRecord = {
          licenseKey: newKey,
          clinicName: reqRecord.clinicName,
          doctorName: reqRecord.doctorName,
          phone: reqRecord.phone,
          specialtyId: reqRecord.specialtyId,
          tier: reqRecord.tier,
          doctorsCount: reqRecord.doctorsCount,
          status: "active",
          expiresAt,
          createdAt: new Date().toISOString(),
          voiceMinutesUsed: 0,
          whatsappSentUsed: 0,
          boundDevices: [],
        };

        await persistLicense(created);

        reqRecord.status = "approved";
        reqRecord.generatedLicenseKey = newKey;
        await persistPaymentRequest(reqRecord);

        return NextResponse.json({
          ok: true,
          license: created,
          request: reqRecord,
        });
      }

      if (action === "admin_update_status") {
        const rawKey = String(body.licenseKey || "").trim().toUpperCase();
        const newStatus = body.status as LicenseStatus;
        if (!["active", "read_only", "expired", "wiped"].includes(newStatus)) {
          return NextResponse.json(
            { ok: false, error: "حالة ترخيص غير صالحة." },
            { status: 400 }
          );
        }

        const license = await findLicenseByKey(rawKey);
        if (!license) {
          return NextResponse.json(
            { ok: false, error: "الترخيص غير موجود." },
            { status: 404 }
          );
        }

        license.status = newStatus;
        if (newStatus === "active" && Number(body.extendDays) > 0) {
          const baseTime = Math.max(Date.now(), Date.parse(license.expiresAt) || Date.now());
          license.expiresAt = new Date(
            baseTime + Number(body.extendDays) * 24 * 60 * 60 * 1000
          ).toISOString();
        }

        await persistLicense(license);
        return NextResponse.json({ ok: true, license });
      }

      if (action === "admin_unbind_devices") {
        const rawKey = String(body.licenseKey || "").trim().toUpperCase();
        const license = await findLicenseByKey(rawKey);
        if (!license) {
          return NextResponse.json(
            { ok: false, error: "الترخيص غير موجود." },
            { status: 404 }
          );
        }

        license.boundDevices = [];
        await persistLicense(license);
        return NextResponse.json({ ok: true, license });
      }
    }

    return NextResponse.json(
      { valid: false, error: "إجراء غير مدعوم." },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { valid: false, error: "خطأ داخلي في خادم التراخيص." },
      { status: 500 }
    );
  }
}
