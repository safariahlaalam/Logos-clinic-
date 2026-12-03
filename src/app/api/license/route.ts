import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';

export type LicenseTier = 'starter' | 'pro' | 'pro_ai' | 'enterprise';
export type LicenseStatus = 'active' | 'suspended' | 'expired';

export interface ClinicLicenseRecord {
  id: string;
  key: string;
  clinicName: string;
  doctorName: string;
  phone: string;
  tier: LicenseTier;
  status: LicenseStatus;
  maxDevices: number;
  boundDevices: string[];
  createdAt: string;
  expiresAt: string;
  notes?: string;
}

const DATA_DIR = path.join(process.cwd(), '.data');
const LICENSES_FILE = path.join(DATA_DIR, 'logos_licenses.json');

// مخزن احتياطي في الذاكرة في حال التشغيل على بيئة Serverless للقراءة فقط
let memoryStore: ClinicLicenseRecord[] | null = null;

function generateLicenseKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const segment = () =>
    Array.from({ length: 4 }, () =>
      chars.charAt(Math.floor(Math.random() * chars.length))
    ).join('');
  return `LOGOS-${segment()}-${segment()}-${segment()}`;
}

function normalizeStatus(record: ClinicLicenseRecord): ClinicLicenseRecord {
  if (record.status === 'suspended') return record;
  const now = Date.now();
  const exp = new Date(record.expiresAt).getTime();
  if (!Number.isNaN(exp) && exp < now) {
    return { ...record, status: 'expired' };
  }
  return { ...record, status: 'active' };
}

function readLicenses(): { records: ClinicLicenseRecord[]; persistent: boolean } {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(LICENSES_FILE)) {
      const seed: ClinicLicenseRecord[] = [
        {
          id: 'lic-demo-01',
          key: 'LOGOS-DEMO-2026-PRO1',
          clinicName: 'عيادة LOGOS التجريبية',
          doctorName: 'د. أحمد عبد الله',
          phone: '07700000000',
          tier: 'pro_ai',
          status: 'active',
          maxDevices: 3,
          boundDevices: [],
          createdAt: new Date().toISOString(),
          expiresAt: new Date(
            Date.now() + 365 * 24 * 60 * 60 * 1000
          ).toISOString(),
          notes: 'مفتاح تجريبي افتراضي للنظام',
        },
      ];
      fs.writeFileSync(LICENSES_FILE, JSON.stringify(seed, null, 2), 'utf8');
      memoryStore = seed;
      return { records: seed, persistent: true };
    }
    const raw = fs.readFileSync(LICENSES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed.map(normalizeStatus)
      : [];
    memoryStore = list;
    return { records: list, persistent: true };
  } catch {
    if (!memoryStore) {
      memoryStore = [
        {
          id: 'lic-mem-01',
          key: 'LOGOS-DEMO-2026-PRO1',
          clinicName: 'عيادة LOGOS التجريبية',
          doctorName: 'د. أحمد عبد الله',
          phone: '07700000000',
          tier: 'pro_ai',
          status: 'active',
          maxDevices: 3,
          boundDevices: [],
          createdAt: new Date().toISOString(),
          expiresAt: new Date(
            Date.now() + 365 * 24 * 60 * 60 * 1000
          ).toISOString(),
        },
      ];
    }
    return { records: memoryStore.map(normalizeStatus), persistent: false };
  }
}

function writeLicenses(records: ClinicLicenseRecord[]): boolean {
  memoryStore = records;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LICENSES_FILE, JSON.stringify(records, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

function verifyOwnerPin(req: NextRequest, bodyPin?: string): boolean {
  const expectedPin = process.env.MASTER_CONTROL_PIN || '2026';
  const headerPin = req.headers.get('x-master-pin') || '';
  const queryPin = req.nextUrl.searchParams.get('pin') || '';
  const provided = (bodyPin || headerPin || queryPin).trim();
  return provided === expectedPin;
}

export async function GET(req: NextRequest) {
  const { records, persistent } = readLicenses();
  const keyParam = req.nextUrl.searchParams.get('key')?.trim().toUpperCase();

  if (keyParam) {
    const found = records.find((r) => r.key.toUpperCase() === keyParam);
    if (!found) {
      return NextResponse.json(
        { ok: false, valid: false, message: 'رمز التفعيل غير موجود.' },
        { status: 404 }
      );
    }
    if (found.status !== 'active') {
      return NextResponse.json(
        {
          ok: false,
          valid: false,
          status: found.status,
          message:
            found.status === 'expired'
              ? 'انتهت صلاحية الاشتراك.'
              : 'تم إيقاف هذا الترخيص مؤقتاً.',
        },
        { status: 403 }
      );
    }
    return NextResponse.json({
      ok: true,
      valid: true,
      license: found,
      persistent,
    });
  }

  if (!verifyOwnerPin(req)) {
    return NextResponse.json(
      { ok: false, message: 'رمز PIN للمالك غير صحيح.' },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: true,
    licenses: records,
    persistent,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || 'verify');
    const { records } = readLicenses();

    // 1. التحقق أو تفعيل الرمز من جهة العيادة (LicenseGate)
    if (action === 'activate' || action === 'verify' || action === 'validate') {
      const inputKey = String(
        body?.key || body?.licenseKey || body?.code || ''
      )
        .trim()
        .toUpperCase();
      const deviceId = String(body?.deviceId || 'default-device').trim();

      if (!inputKey) {
        return NextResponse.json(
          { ok: false, valid: false, message: 'يرجى إدخال رمز التفعيل.' },
          { status: 400 }
        );
      }

      const idx = records.findIndex((r) => r.key.toUpperCase() === inputKey);
      if (idx === -1) {
        return NextResponse.json(
          { ok: false, valid: false, message: 'رمز التفعيل غير صحيح.' },
          { status: 404 }
        );
      }

      const current = normalizeStatus(records[idx]);
      if (current.status === 'suspended') {
        return NextResponse.json(
          {
            ok: false,
            valid: false,
            message: 'هذا الترخيص موقوف من قبل الإدارة.',
          },
          { status: 403 }
        );
      }
      if (current.status === 'expired') {
        return NextResponse.json(
          {
            ok: false,
            valid: false,
            message: 'انتهت صلاحية الترخيص. يرجى التجديد.',
          },
          { status: 403 }
        );
      }

      const alreadyBound = current.boundDevices.includes(deviceId);
      if (!alreadyBound && current.boundDevices.length >= current.maxDevices) {
        return NextResponse.json(
          {
            ok: false,
            valid: false,
            message: `تم الوصول للحد الأقصى للأجهزة (${current.maxDevices}). تواصل مع الدعم لتصفير الأجهزة.`,
          },
          { status: 403 }
        );
      }

      const updated: ClinicLicenseRecord = {
        ...current,
        boundDevices: alreadyBound
          ? current.boundDevices
          : [...current.boundDevices, deviceId],
      };

      const nextRecords = [...records];
      nextRecords[idx] = updated;
      const persistent = writeLicenses(nextRecords);

      return NextResponse.json({
        ok: true,
        valid: true,
        license: updated,
        tier: updated.tier,
        expiresAt: updated.expiresAt,
        persistent,
      });
    }

    // بقية العمليات تتطلب صلاحية المالك (Master PIN)
    if (!verifyOwnerPin(req, body?.pin)) {
      return NextResponse.json(
        { ok: false, message: 'غير مصرح: رمز المالك غير صحيح.' },
        { status: 401 }
      );
    }

    // 2. إنشاء ترخيص جديد
    if (action === 'create' || action === 'generate') {
      const clinicName = String(body?.clinicName || '').trim();
      const doctorName = String(body?.doctorName || '').trim();
      const phone = String(body?.phone || '').trim();
      const tier = (['starter', 'pro', 'pro_ai', 'enterprise'].includes(
        body?.tier
      )
        ? body.tier
        : 'pro_ai') as LicenseTier;
      const durationDays = Math.max(1, Number(body?.durationDays) || 365);
      const maxDevices = Math.max(1, Number(body?.maxDevices) || 2);
      const notes = String(body?.notes || '').trim();

      if (!clinicName || !doctorName) {
        return NextResponse.json(
          { ok: false, message: 'اسم العيادة واسم الطبيب مطلوبان.' },
          { status: 400 }
        );
      }

      let newKey = generateLicenseKey();
      while (records.some((r) => r.key === newKey)) {
        newKey = generateLicenseKey();
      }

      const now = new Date();
      const expiresAt = new Date(
        now.getTime() + durationDays * 24 * 60 * 60 * 1000
      ).toISOString();

      const newLicense: ClinicLicenseRecord = {
        id: `lic-${Date.now()}`,
        key: newKey,
        clinicName,
        doctorName,
        phone,
        tier,
        status: 'active',
        maxDevices,
        boundDevices: [],
        createdAt: now.toISOString(),
        expiresAt,
        notes,
      };

      const nextRecords = [newLicense, ...records];
      const persistent = writeLicenses(nextRecords);

      return NextResponse.json({
        ok: true,
        license: newLicense,
        licenses: nextRecords,
        persistent,
      });
    }

    // 3. تفعيل / إيقاف ترخيص
    if (action === 'toggle_status') {
      const id = String(body?.id || '');
      const nextRecords = records.map((r) => {
        if (r.id !== id) return r;
        const nextStatus: LicenseStatus =
          r.status === 'suspended' ? 'active' : 'suspended';
        return normalizeStatus({ ...r, status: nextStatus });
      });
      const persistent = writeLicenses(nextRecords);
      return NextResponse.json({ ok: true, licenses: nextRecords, persistent });
    }

    // 4. تمديد مدة الاشتراك
    if (action === 'extend') {
      const id = String(body?.id || '');
      const addDays = Math.max(1, Number(body?.days) || 30);
      const nextRecords = records.map((r) => {
        if (r.id !== id) return r;
        const baseTime = Math.max(Date.now(), new Date(r.expiresAt).getTime());
        const newExp = new Date(
          baseTime + addDays * 24 * 60 * 60 * 1000
        ).toISOString();
        return { ...r, status: 'active' as const, expiresAt: newExp };
      });
      const persistent = writeLicenses(nextRecords);
      return NextResponse.json({ ok: true, licenses: nextRecords, persistent });
    }

    // 5. تصفير الأجهزة المرتبطة
    if (action === 'reset_device') {
      const id = String(body?.id || '');
      const nextRecords = records.map((r) =>
        r.id === id ? { ...r, boundDevices: [] } : r
      );
      const persistent = writeLicenses(nextRecords);
      return NextResponse.json({ ok: true, licenses: nextRecords, persistent });
    }

    // 6. حذف ترخيص
    if (action === 'delete') {
      const id = String(body?.id || '');
      const nextRecords = records.filter((r) => r.id !== id);
      const persistent = writeLicenses(nextRecords);
      return NextResponse.json({ ok: true, licenses: nextRecords, persistent });
    }

    return NextResponse.json(
      { ok: false, message: 'إجراء غير معروف.' },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: 'حدث خطأ في معالجة طلب الترخيص.' },
      { status: 500 }
    );
  }
}
