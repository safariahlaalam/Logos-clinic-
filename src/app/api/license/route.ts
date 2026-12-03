import { NextRequest, NextResponse } from 'next/server';
import {
  SubscriptionPlanId,
  calculateSubscriptionPrice,
} from '@/types/logos';

const BUILTIN_VALID_KEYS: Record<
  string,
  { clinicId: string; clinicName: string; doctorName: string; tier: SubscriptionPlanId }
> = {
  'LOGOS-PRO-2026': {
    clinicId: 'CLN-PRO-2026',
    clinicName: 'عيادة لوغوس التخصصية',
    doctorName: 'د. الطبيب المعتمد',
    tier: 'pro',
  },
  'LOGOS-AI-2026': {
    clinicId: 'CLN-AI-2026',
    clinicName: 'مركز لوغوس الطبي الذكي',
    doctorName: 'د. الطبيب المعتمد',
    tier: 'pro_ai',
  },
  'LOGOS-ENTERPRISE-2026': {
    clinicId: 'CLN-ENT-2026',
    clinicName: 'مجمع لوغوس الطبي المتكامل',
    doctorName: 'د. المدير الطبي',
    tier: 'enterprise',
  },
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || '');

    // 1. تفعيل مفتاح ترخيص
    if (action === 'activate') {
      const rawKey = String(body?.licenseKey || '')
        .trim()
        .toUpperCase();

      if (!rawKey) {
        return NextResponse.json(
          { valid: false, error: 'يرجى إدخال رمز التفعيل.' },
          { status: 400 }
        );
      }

      const envMasterKey = (
        process.env.LOGOS_MASTER_LICENSE_KEY || ''
      ).toUpperCase();

      const matchedBuiltin = BUILTIN_VALID_KEYS[rawKey];
      // يدعم صيغ LOGOS-XXXX-XXXX وكذلك LOGOS-PRO-XXXX-XXXX الصادرة من لوحة المالك
      const matchesPattern = /^LOGOS-[A-Z0-9]{2,12}(-[A-Z0-9]{2,12}){1,3}$/.test(
        rawKey
      );

      if (!matchedBuiltin && !matchesPattern && rawKey !== envMasterKey) {
        return NextResponse.json(
          {
            valid: false,
            error:
              'رمز التفعيل غير صحيح. تأكد من كتابة الرمز بصيغة LOGOS-XXXX-XXXX.',
          },
          { status: 401 }
        );
      }

      const expiresDate = new Date();
      expiresDate.setFullYear(expiresDate.getFullYear() + 1);

      const derivedClinicId =
        matchedBuiltin?.clinicId ||
        `CLN-${rawKey.replace(/[^A-Z0-9]/g, '').slice(-8)}`;

      return NextResponse.json({
        valid: true,
        license: {
          clinicId: derivedClinicId,
          licenseKey: rawKey,
          clinicName: matchedBuiltin?.clinicName || 'عيادة LOGOS الطبية',
          doctorName: matchedBuiltin?.doctorName || 'د. الطبيب المعالج',
          tier: matchedBuiltin?.tier || 'pro_ai',
          expiresAt: expiresDate.toISOString(),
        },
      });
    }

    // 2. تسجيل طلب اشتراك ودفع إلكتروني
    if (action === 'request_payment') {
      const clinicName = String(body?.clinicName || '').trim();
      const doctorName = String(body?.doctorName || '').trim();
      const phone = String(body?.phone || '').trim();
      const tier = (body?.tier || 'pro_ai') as SubscriptionPlanId;
      const doctorsCount = Math.max(1, Number(body?.doctorsCount || 1));
      const billingCycle =
        body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';

      if (!clinicName || !doctorName || !phone) {
        return NextResponse.json(
          {
            ok: false,
            error: 'بيانات العيادة والطبيب ورقم الهاتف مطلوبة لإصدار الطلب.',
          },
          { status: 400 }
        );
      }

      const pricing = calculateSubscriptionPrice(tier, doctorsCount);
      const amountIqd =
        billingCycle === 'yearly' ? pricing.yearlyIqd : pricing.monthlyIqd;

      const requestId = `REQ-${Date.now().toString().slice(-6)}`;
      const supportWhatsApp =
        process.env.DEVELOPER_WHATSAPP || '9647700009922';

      return NextResponse.json({
        ok: true,
        request: {
          id: requestId,
          clinicName,
          doctorName,
          phone,
          tier,
          doctorsCount,
          billingCycle,
          amountIqd,
          createdAt: new Date().toISOString(),
        },
        developerQiCard: {
          cardNumber:
            process.env.DEVELOPER_QI_CARD_NUMBER || '7114-8820-4419-9021',
          supportWhatsApp,
        },
      });
    }

    return NextResponse.json(
      { ok: false, error: 'إجراء غير مدعوم.' },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'حدث خطأ أثناء معالجة الطلب على الخادم.' },
      { status: 500 }
    );
  }
}
