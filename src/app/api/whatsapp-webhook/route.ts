// src/app/api/whatsapp-webhook/route.ts
import { NextRequest, NextResponse } from "next/server";
import { buildGoogleReviewRewardMessage } from "@/lib/clinical-calculators";
import {
  findRecoveryByPhone,
  upsertServerRecoveryEntry,
  parsePatientRecoveryReply,
  dispatchWhatsAppCloudText,
} from "@/lib/recovery-store";

// التحقق الرسمي من Webhook عند الربط في لوحة مطوري Meta
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expectedToken =
    process.env.WHATSAPP_VERIFY_TOKEN || "logos_clinic_verify_2026";

  if (mode === "subscribe" && token === expectedToken && challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json(
    { ok: false, error: "Webhook verification failed" },
    { status: 403 }
  );
}

// استقبال رسائل المرضى الواردة ومعالجتها تلقائياً
export async function POST(req: NextRequest) {
  try {
    const payload = await req.json().catch(() => null);
    if (!payload || !Array.isArray(payload.entry)) {
      return NextResponse.json({ ok: true });
    }

    for (const entry of payload.entry) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value;
        const messages = Array.isArray(value?.messages) ? value.messages : [];

        for (const msg of messages) {
          const fromPhone = String(msg?.from || "");
          const textBody = String(msg?.text?.body || "").trim();
          if (!fromPhone || !textBody) continue;

          const existing = findRecoveryByPhone(fromPhone);
          if (!existing) continue;

          const parsedStatus = parsePatientRecoveryReply(textBody);
          if (!parsedStatus) continue;

          if (parsedStatus === "improved") {
            const rewardText = buildGoogleReviewRewardMessage({
              clinicName: existing.clinicName,
              patientName: existing.patientName,
              googleMapsUrl: existing.googleMapsUrl,
            });

            const sent = await dispatchWhatsAppCloudText({
              toPhone: fromPhone,
              bodyText: rewardText,
            });

            upsertServerRecoveryEntry({
              ...existing,
              recoveryStatus: "improved",
              googleReviewSent: sent.sentViaCloud || true,
              urgentDoctorAlert: false,
              lastPatientReply: textBody,
            });
          } else if (parsedStatus === "slight") {
            await dispatchWhatsAppCloudText({
              toPhone: fromPhone,
              bodyText: `نشكر تواصلك معنا يا ${existing.patientName} 🌿. نتمنى لك الشفاء العاجل، وننصحك بالاستمرار على العلاج الموصوف بدقة، وفي حال استمرار الأعراض يسعدنا استقبالك في ${existing.clinicName}.`,
            });

            upsertServerRecoveryEntry({
              ...existing,
              recoveryStatus: "slight",
              urgentDoctorAlert: false,
              lastPatientReply: textBody,
            });
          } else if (parsedStatus === "same") {
            await dispatchWhatsAppCloudText({
              toPhone: fromPhone,
              bodyText: `سلامتك أولويتنا يا ${existing.patientName} 🩺. تم إرسال تنبيه عاجل للطبيب في ${existing.clinicName} لمراجعة حالتك، وسنتواصل معك لتحديد أقرب موعد فحص.`,
            });

            upsertServerRecoveryEntry({
              ...existing,
              recoveryStatus: "same",
              urgentDoctorAlert: true,
              lastPatientReply: textBody,
            });
          }
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
