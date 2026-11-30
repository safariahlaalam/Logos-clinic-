// src/app/api/whatsapp-recovery/route.ts
import { NextRequest, NextResponse } from "next/server";
import {
  buildRecoveryFollowUpMessage,
  buildGoogleReviewRewardMessage,
} from "@/lib/clinical-calculators";
import {
  upsertServerRecoveryEntry,
  getAllServerRecoveries,
  dispatchWhatsAppCloudText,
} from "@/lib/recovery-store";

export async function GET() {
  const items = getAllServerRecoveries();
  return NextResponse.json({
    ok: true,
    cloudConfigured: Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    ),
    items,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "بيانات الطلب غير صالحة." },
        { status: 400 }
      );
    }

    const action = String(body.action || "send_followup");

    if (action === "send_followup") {
      const visitId = String(body.visitId || `vis_${Date.now()}`);
      const clinicName = String(body.clinicName || "العيادة الطبية");
      const patientName = String(body.patientName || "المراجع الكريم");
      const patientPhone = String(body.patientPhone || "");
      const diagnosis = String(body.diagnosis || "الاستشارة الطبية");
      const followUpDate = String(
        body.followUpDate || new Date().toISOString().split("T")[0]
      );
      const googleMapsUrl = String(
        body.googleMapsUrl || "https://g.page/r/your-clinic-review"
      );

      if (!patientPhone.trim()) {
        return NextResponse.json(
          { ok: false, error: "رقم هاتف المريض مطلوب لإرسال الرسالة." },
          { status: 400 }
        );
      }

      const messageText = buildRecoveryFollowUpMessage({
        clinicName,
        patientName,
        diagnosis,
      });

      const entry = upsertServerRecoveryEntry({
        visitId,
        rawPhone: patientPhone,
        patientName,
        clinicName,
        diagnosis,
        followUpDate,
        googleMapsUrl,
        recoveryStatus: "pending",
        googleReviewSent: false,
        urgentDoctorAlert: false,
      });

      const dispatch = await dispatchWhatsAppCloudText({
        toPhone: patientPhone,
        bodyText: messageText,
      });

      return NextResponse.json({
        ok: true,
        sentViaCloud: dispatch.sentViaCloud,
        fallbackWaUrl: dispatch.fallbackWaUrl,
        normalizedPhone: dispatch.normalizedPhone,
        cloudError: dispatch.error,
        entry,
      });
    }

    if (action === "send_review_reward") {
      const visitId = String(body.visitId || `vis_${Date.now()}`);
      const clinicName = String(body.clinicName || "العيادة الطبية");
      const patientName = String(body.patientName || "المراجع الكريم");
      const patientPhone = String(body.patientPhone || "");
      const diagnosis = String(body.diagnosis || "الاستشارة الطبية");
      const followUpDate = String(
        body.followUpDate || new Date().toISOString().split("T")[0]
      );
      const googleMapsUrl = String(
        body.googleMapsUrl || "https://g.page/r/your-clinic-review"
      );

      const messageText = buildGoogleReviewRewardMessage({
        clinicName,
        patientName,
        googleMapsUrl,
      });

      const entry = upsertServerRecoveryEntry({
        visitId,
        rawPhone: patientPhone,
        patientName,
        clinicName,
        diagnosis,
        followUpDate,
        googleMapsUrl,
        recoveryStatus: "improved",
        googleReviewSent: true,
        urgentDoctorAlert: false,
      });

      const dispatch = await dispatchWhatsAppCloudText({
        toPhone: patientPhone,
        bodyText: messageText,
      });

      return NextResponse.json({
        ok: true,
        sentViaCloud: dispatch.sentViaCloud,
        fallbackWaUrl: dispatch.fallbackWaUrl,
        entry,
      });
    }

    return NextResponse.json(
      { ok: false, error: "إجراء غير مدعوم." },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "حدث خطأ غير متوقع في خادم المتابعة." },
      { status: 500 }
    );
  }
}
