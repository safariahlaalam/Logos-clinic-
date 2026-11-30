/**
 * فحص نبض الترخيص مع لوحة المالك (Super-Admin):
 * في حال صدور أمر Remote Wipe من المالك، يُنفذ المسح المحلي فوراً ويُغلق النظام.
 */
export async function syncLicenseHeartbeatWithServer(
  licenseKey: string,
  deviceId?: string,
  deltas?: { aiScribesDelta?: number; whatsappDelta?: number }
): Promise<{ active: boolean; wiped: boolean; reason?: string }> {
  try {
    const res = await fetch('/api/super-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'heartbeat',
        licenseKey,
        deviceId,
        aiScribesDelta: deltas?.aiScribesDelta || 0,
        whatsappDelta: deltas?.whatsappDelta || 0,
      }),
    });

    if (!res.ok) return { active: true, wiped: false };
    const data = await res.json();

    if (data.remoteWipe) {
      executeRemoteWipe(data.wipeReason || 'تم إيقاف ومسح بيانات هذه النسخة عن بُعد من قبل الإدارة.');
      return { active: false, wiped: true, reason: data.wipeReason };
    }

    if (data.status === 'suspended' || data.status === 'expired') {
      return {
        active: false,
        wiped: false,
        reason:
          data.status === 'suspended'
            ? 'تم إيقاف هذا الترخيص مؤقتاً. يرجى التواصل مع إدارة Logos Clinic.'
            : 'انتهت صلاحية الاشتراك. يرجى تجديد الترخيص.',
      };
    }

    return { active: true, wiped: false };
  } catch {
    // السماح بالعمل أوفلاين عند انقطاع الإنترنت ما لم يكن الجهاز ممسوحاً مسبقاً
    return { active: !isDeviceRemotelyWiped(), wiped: isDeviceRemotelyWiped() };
  }
}
