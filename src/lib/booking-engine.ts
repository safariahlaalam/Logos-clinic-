import {
  ClinicBookingSettings,
  OutboundWhatsAppAction,
  QueueItem,
  QueueVisitType,
  WhatsAppConversationSession,
} from '@/types/logos';
import { buildWhatsAppLink } from '@/lib/clinical-calculators';
import { normalizeIraqWhatsAppPhone } from '@/lib/recovery-store';

export const DEFAULT_CLINIC_SETTINGS: ClinicBookingSettings = {
  clinicId: 'clinic-main-01',
  clinicName: 'عيادة لوغوس التخصصية',
  doctorName: 'د. حيدر الكاظمي',
  whatsappNumber: '9647700000000',
  phoneNumberId: 'DEFAULT_PHONE_ID',
  googleReviewUrl: 'https://g.page/r/your-clinic-review/review',
  workStartTime: '16:00',
  avgConsultMinutes: 10,
  reminderLeadMinutes: 180, // 3 ساعات افتراضياً
  confirmationGraceMinutes: 40, // 40 دقيقة مهلة قبل الاستبدال التلقائي
  delayOffsetMinutes: 0,
  autoReplacementEnabled: true,
  newVisitFee: 25000,
  followUpFee: 10000,
};

/** تحويل الأرقام العربية/الفارسية إلى إنجليزية وتنظيف النص */
export function normalizeArabicDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim();
}

export function hhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr || '16', 10);
  const m = parseInt(mStr || '0', 10);
  return (isNaN(h) ? 16 : h) * 60 + (isNaN(m) ? 0 : m);
}

export function minutesToHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatArabicTime12H(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const period = h24 >= 12 ? 'مساءً' : 'صباحاً';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function getNextBaseTicketNumber(queue: QueueItem[]): number {
  if (queue.length === 0) return 1;
  return Math.max(...queue.map((q) => q.ticketNumber)) + 1;
}

/**
 * خوارزمية الطابور الديناميكي المتدحرج (Dynamic Rolling Queue):
 * تحسب ساعة الدخول المتوقعة بدقة لكل مراجع بناءً على:
 * - وقت بدء العيادة أو الوقت الحالي (أيهما أبعد)
 * - إزاحة التأخير الطارئة للطبيب
 * - المراجع الموجود حالياً داخل غرفة الفحص
 * - أولوية عودة التحاليل السريعة (بدون كشفية ثانية)
 * - متوسط مدة الفحص (مع احتساب 60% من المدة لعودة التحاليل)
 */
export function recalculateDynamicQueue(
  queue: QueueItem[],
  settings: ClinicBookingSettings,
  referenceNow: Date = new Date()
): QueueItem[] {
  const nowMinutes = referenceNow.getHours() * 60 + referenceNow.getMinutes();
  const startMinutes = hhmmToMinutes(settings.workStartTime);
  const baseStart = Math.max(nowMinutes, startMinutes) + (settings.delayOffsetMinutes || 0);

  const inProgressItem = queue.find((q) => q.status === 'in-progress');
  let rollingCursor = baseStart + (inProgressItem ? Math.max(4, Math.round(settings.avgConsultMinutes * 0.5)) : 0);

  // المراجعون الفعّالون في صف الانتظار
  const activeStatuses = new Set(['waiting', 'awaiting-confirmation', 'confirmed']);
  const activeQueue = queue
    .filter((q) => activeStatuses.has(q.status))
    .sort((a, b) => {
      // عودة التحاليل تأخذ أولوية الإدراج السريع
      if (a.visitType === 'lab-return' && b.visitType !== 'lab-return') return -1;
      if (b.visitType === 'lab-return' && a.visitType !== 'lab-return') return 1;
      return a.ticketNumber - b.ticketNumber;
    });

  const computedMap = new Map<
    string,
    { expectedStartTime: string; expectedTimeFormatted: string; estimatedWaitMinutes: number }
  >();

  for (const item of activeQueue) {
    const slotDuration =
      item.visitType === 'lab-return'
        ? Math.max(5, Math.round(settings.avgConsultMinutes * 0.6))
        : settings.avgConsultMinutes;

    computedMap.set(item.id, {
      expectedStartTime: minutesToHHMM(rollingCursor),
      expectedTimeFormatted: formatArabicTime12H(rollingCursor),
      estimatedWaitMinutes: Math.max(0, rollingCursor - nowMinutes),
    });

    rollingCursor += slotDuration;
  }

  return queue.map((item) => {
    if (item.status === 'in-progress') {
      return {
        ...item,
        expectedStartTime: minutesToHHMM(nowMinutes),
        expectedTimeFormatted: 'داخل الغرفة الآن',
        estimatedWaitMinutes: 0,
      };
    }

    const updated = computedMap.get(item.id);
    if (updated) {
      return { ...item, ...updated };
    }

    // لقائمة الانتظار السريعة: نعرض أقرب وقت شاغر محتمل
    if (item.status === 'waitlist') {
      return {
        ...item,
        expectedStartTime: minutesToHHMM(rollingCursor),
        expectedTimeFormatted: `تقديري ${formatArabicTime12H(rollingCursor)}`,
        estimatedWaitMinutes: Math.max(0, rollingCursor - nowMinutes),
      };
    }

    return item;
  });
}

function createOutboundAction(
  toPhone: string,
  patientName: string,
  text: string,
  reason: OutboundWhatsAppAction['reason']
): OutboundWhatsAppAction {
  const normalized = normalizeIraqWhatsAppPhone(toPhone);
  return {
    toPhone: normalized,
    patientName,
    text,
    waMeUrl: buildWhatsAppLink(normalized, text),
    reason,
  };
}

/**
 * آلة حالات المحادثة الموحدة لواتساب (Conversation State Machine):
 * تدير:
 * 1. مسار الحجز المؤتمت (الاسم الثلاثي -> نوع الزيارة -> الرقم الأساسي + الوقت المرن)
 * 2. بوابة التأكيد المبكر (1 مؤكد / 2 اعتذار -> نقل للمتأخرين وعرض الشاغر على قائمة الانتظار)
 * 3. استلام الشواغر الفوري من قائمة الانتظار السريعة (1)
 * 4. الاستعلام اللحظي عن الدور (دوري / موعدي) أو الإلغاء (إلغاء)
 */
export function processIncomingWhatsAppBookingMessage(params: {
  rawPhone: string;
  rawText: string;
  profileName?: string;
  settings: ClinicBookingSettings;
  queue: QueueItem[];
  session?: WhatsAppConversationSession;
  now?: Date;
}): {
  handled: boolean;
  updatedQueue: QueueItem[];
  updatedSession: WhatsAppConversationSession;
  outboundActions: OutboundWhatsAppAction[];
} {
  const now = params.now || new Date();
  const phone = normalizeIraqWhatsAppPhone(params.rawPhone);
  const text = normalizeArabicDigits(params.rawText);
  const lower = text.toLowerCase();

  let queue = recalculateDynamicQueue([...params.queue], params.settings, now);
  const outboundActions: OutboundWhatsAppAction[] = [];

  const session: WhatsAppConversationSession = params.session || {
    phone,
    clinicId: params.settings.clinicId,
    state: 'IDLE',
    updatedAt: now.toISOString(),
  };

  // البحث عن حجز فعّال لهذا الرقم
  const activeItem = queue.find(
    (q) =>
      normalizeIraqWhatsAppPhone(q.patientPhone) === phone &&
      ['waiting', 'awaiting-confirmation', 'confirmed', 'waitlist', 'latecomer'].includes(q.status)
  );

  // 1) أوامر الاستعلام السريع عن الدور في أي وقت
  if (['دوري', 'موعدي', 'حالتي', 'الوقت', 'متى دوري'].some((kw) => lower.includes(kw))) {
    if (activeItem) {
      const aheadCount = queue.filter(
        (q) =>
          ['waiting', 'awaiting-confirmation', 'confirmed'].includes(q.status) &&
          q.ticketNumber < activeItem.ticketNumber
      ).length;

      const msg =
        activeItem.status === 'waitlist'
          ? `أهلاً ${activeItem.patientName}، أنت مسجّل في *قائمة الانتظار السريعة* لدى ${params.settings.clinicName}.\nسنراسلك فوراً بمجرد توفر شاغر لتثبيته برقم 1.`
          : `أهلاً *${activeItem.patientName}*، تفاصيل دورك المحدّثة في *${params.settings.clinicName}*:\n` +
            `• رقم دورك الأساسي: *#${activeItem.ticketNumber}*\n` +
            `• المراجعون قبلك حالياً: *${aheadCount}*\n` +
            `• ساعة الدخول التقديرية الآن: *${activeItem.expectedTimeFormatted}*\n\n` +
            `_(ملاحظة: التوقيت تقديري مرن ويتحدّث آلياً حسب سرعة الفحص)_`;

      outboundActions.push(createOutboundAction(phone, activeItem.patientName, msg, 'status-check'));
      return {
        handled: true,
        updatedQueue: queue,
        updatedSession: { ...session, updatedAt: now.toISOString() },
        outboundActions,
      };
    }
  }

  // 2) أمر إلغاء الموعد من المريض -> تفعيل الاستبدال التلقائي فوراً
  if (['الغاء', 'إلغاء', 'الغي', 'ألغي'].some((kw) => lower === kw || lower.startsWith(`${kw} `))) {
    if (activeItem) {
      queue = queue.map((q) => (q.id === activeItem.id ? { ...q, status: 'cancelled' } : q));
      queue = recalculateDynamicQueue(queue, params.settings, now);

      outboundActions.push(
        createOutboundAction(
          phone,
          activeItem.patientName,
          `تم إلغاء حجزك رقم *#${activeItem.ticketNumber}* في ${params.settings.clinicName} بنجاح. نتمنى لك دوام الصحة والعافية.`,
          'moved-to-latecomers'
        )
      );

      // عرض الشاغر فوراً لأول شخص في قائمة الانتظار السريعة
      const offerAction = offerVacancyToTopWaitlist(queue, params.settings, activeItem);
      if (offerAction) {
        queue = offerAction.updatedQueue;
        outboundActions.push(offerAction.action);
      }

      return {
        handled: true,
        updatedQueue: queue,
        updatedSession: { phone, clinicId: params.settings.clinicId, state: 'IDLE', updatedAt: now.toISOString() },
        outboundActions,
      };
    }
  }

  // 3) حالة بوابة التأكيد المبكر (AWAITING_ARRIVAL_CONFIRM)
  if (
    session.state === 'AWAITING_ARRIVAL_CONFIRM' ||
    activeItem?.status === 'awaiting-confirmation'
  ) {
    const targetItem = activeItem || queue.find((q) => q.id === session.activeQueueItemId);
    if (targetItem) {
      if (text === '1' || lower.includes('مؤكد') || lower.includes('نعم') || lower.includes('احضر')) {
        queue = queue.map((q) =>
          q.id === targetItem.id
            ? { ...q, status: 'confirmed', confirmedAt: now.toISOString() }
            : q
        );
        queue = recalculateDynamicQueue(queue, params.settings, now);
        const refreshed = queue.find((q) => q.id === targetItem.id)!;

        outboundActions.push(
          createOutboundAction(
            phone,
            targetItem.patientName,
            `✅ تم تأكيد حضورك بنجاح في *${params.settings.clinicName}*.\n` +
              `• رقم دورك الأساسي: *#${refreshed.ticketNumber}*\n` +
              `• ساعة الدخول التقديرية: *${refreshed.expectedTimeFormatted}*\n\n` +
              `يرجى التواجد في صالة الانتظار قبل الموعد بـ 5 إلى 10 دقائق فقط.`,
            'booking-confirmed'
          )
        );

        return {
          handled: true,
          updatedQueue: queue,
          updatedSession: { phone, clinicId: params.settings.clinicId, state: 'IDLE', updatedAt: now.toISOString() },
          outboundActions,
        };
      }

      if (text === '2' || lower.includes('اعتذار') || lower.includes('تأجيل') || lower.includes('تاجيل')) {
        queue = queue.map((q) => (q.id === targetItem.id ? { ...q, status: 'latecomer' } : q));
        queue = recalculateDynamicQueue(queue, params.settings, now);

        outboundActions.push(
          createOutboundAction(
            phone,
            targetItem.patientName,
            `تم استلام اعتذارك ونقل حجزك (#${targetItem.ticketNumber}) إلى *قائمة المتأخرين المرنة* دون إلغائه بالكامل.\nعند حضورك للعيادة أبلغ الاستقبال لإدراجك في أقرب فاصل زمني متاح.`,
            'moved-to-latecomers'
          )
        );

        // عرض الشاغر على أول شخص في قائمة الانتظار السريعة
        if (params.settings.autoReplacementEnabled) {
          const offer = offerVacancyToTopWaitlist(queue, params.settings, targetItem);
          if (offer) {
            queue = offer.updatedQueue;
            outboundActions.push(offer.action);
          }
        }

        return {
          handled: true,
          updatedQueue: queue,
          updatedSession: { phone, clinicId: params.settings.clinicId, state: 'IDLE', updatedAt: now.toISOString() },
          outboundActions,
        };
      }
    }
  }

  // 4) حالة عرض شاغر على شخص في قائمة الانتظار السريعة (WAITLIST_OFFER_SENT)
  if (session.state === 'WAITLIST_OFFER_SENT' && activeItem?.status === 'waitlist') {
    if (text === '1' || lower.includes('نعم') || lower.includes('موافق') || lower.includes('احجز')) {
      const assignedTicket = session.offeredTicketNumber || getNextBaseTicketNumber(queue);
      queue = queue.map((q) =>
        q.id === activeItem.id
          ? {
              ...q,
              ticketNumber: assignedTicket,
              status: 'confirmed',
              source: 'waitlist-promoted',
              confirmedAt: now.toISOString(),
            }
          : q
      );
      queue = recalculateDynamicQueue(queue, params.settings, now);
      const promoted = queue.find((q) => q.id === activeItem.id)!;

      outboundActions.push(
        createOutboundAction(
          phone,
          promoted.patientName,
          `🎉 تم تثبيت الشاغر لك بنجاح في *${params.settings.clinicName}*!\n` +
            `• رقم دورك: *#${promoted.ticketNumber}*\n` +
            `• ساعة الدخول التقديرية: *${promoted.expectedTimeFormatted}*\n` +
            `يرجى التوجه للعيادة قبل الموعد بـ 10 دقائق.`,
          'booking-confirmed'
        )
      );

      return {
        handled: true,
        updatedQueue: queue,
        updatedSession: { phone, clinicId: params.settings.clinicId, state: 'IDLE', updatedAt: now.toISOString() },
        outboundActions,
      };
    }

    if (text === '2' || lower.includes('لا')) {
      outboundActions.push(
        createOutboundAction(
          phone,
          activeItem.patientName,
          `لا بأس، ستبقى في *قائمة الانتظار السريعة* وسنبلغك عند توفر فرصة أخرى مناسبة.`,
          'status-check'
        )
      );
      return {
        handled: true,
        updatedQueue: queue,
        updatedSession: { phone, clinicId: params.settings.clinicId, state: 'IDLE', updatedAt: now.toISOString() },
        outboundActions,
      };
    }
  }

  // 5) مسار الحجز المؤتمت: استلام الاسم الثلاثي (BOOKING_AWAITING_NAME)
  if (session.state === 'BOOKING_AWAITING_NAME') {
    // استخراج الاسم ورقم هاتف بديل إن كتبه المراجع مع الاسم
    const phoneMatch = text.match(/(07\d{9}|9647\d{9})/);
    const cleanName = text.replace(/(07\d{9}|9647\d{9})/g, '').replace(/[-–:،]/g, ' ').trim();
    const words = cleanName.split(/\s+/).filter(Boolean);

    if (words.length < 2) {
      outboundActions.push(
        createOutboundAction(
          phone,
          params.profileName || 'مراجعنا الكريم',
          `يرجى كتابة *الاسم الثلاثي الكامل* للمريض لتثبيت الحجز بدقة (مثال: علي حسين محمد).`,
          'booking-prompt'
        )
      );
      return {
        handled: true,
        updatedQueue: queue,
        updatedSession: { ...session, updatedAt: now.toISOString() },
        outboundActions,
      };
    }

    const fullName = words.slice(0, 4).join(' ');
    outboundActions.push(
      createOutboundAction(
        phone,
        fullName,
        `أهلاً *${fullName}*، تم تسجيل رقمك تلقائياً (${phoneMatch ? normalizeIraqWhatsAppPhone(phoneMatch[0]) : phone}).\n\n` +
          `يرجى اختيار نوع الزيارة بإرسال الرقم فقط:\n` +
          `*1* — كشف جديد\n` +
          `*2* — مراجعة\n` +
          `*3* — قائمة الانتظار السريعة (إبلاغي فور توفر شاغر مبكر)`,
        'booking-prompt'
      )
    );

    return {
      handled: true,
      updatedQueue: queue,
      updatedSession: {
        phone,
        clinicId: params.settings.clinicId,
        state: 'BOOKING_AWAITING_TYPE',
        tempPatientName: fullName,
        updatedAt: now.toISOString(),
      },
      outboundActions,
    };
  }

  // 6) مسار الحجز المؤتمت: اختيار نوع الزيارة وتثبيت الرقم الأساسي والوقت المرن (BOOKING_AWAITING_TYPE)
  if (session.state === 'BOOKING_AWAITING_TYPE') {
    const patientName = session.tempPatientName || params.profileName || 'مراجع كريم';
    let visitType: QueueVisitType | null = null;

    if (text === '1' || lower.includes('كشف')) visitType = 'new';
    else if (text === '2' || lower.includes('مراجع')) visitType = 'follow-up';
    else if (text === '3' || lower.includes('انتظار') || lower.includes('سريع')) visitType = 'waitlist';

    if (!visitType) {
      outboundActions.push(
        createOutboundAction(
          phone,
          patientName,
          `يرجى إرسال رقم الخيار الصحيح:\n*1* كشف جديد\n*2* مراجعة\n*3* قائمة الانتظار السريعة`,
          'booking-prompt'
        )
      );
      return {
        handled: true,
        updatedQueue: queue,
        updatedSession: { ...session, updatedAt: now.toISOString() },
        outboundActions,
      };
    }

    const ticketNumber = getNextBaseTicketNumber(queue);
    const newItem: QueueItem = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clinicId: params.settings.clinicId,
      ticketNumber,
      patientName,
      patientPhone: phone,
      visitType,
      status: visitType === 'waitlist' ? 'waitlist' : 'waiting',
      feeAmount:
        visitType === 'new'
          ? params.settings.newVisitFee
          : visitType === 'follow-up'
          ? params.settings.followUpFee
          : 0,
      bookedAt: now.toISOString(),
      expectedStartTime: params.settings.workStartTime,
      expectedTimeFormatted: '',
      estimatedWaitMinutes: 0,
      source: 'whatsapp-bot',
    };

    queue = recalculateDynamicQueue([...queue, newItem], params.settings, now);
    const saved = queue.find((q) => q.id === newItem.id)!;
    const reminderHours = Math.round(params.settings.reminderLeadMinutes / 60);

    if (visitType === 'waitlist') {
      outboundActions.push(
        createOutboundAction(
          phone,
          patientName,
          `⚡ تم إدراجك بنجاح في *قائمة الانتظار السريعة* لدى ${params.settings.clinicName}.\n` +
            `سنرسل لك تنبيهاً فورياً بمجرد اعتذار أو تأخر أي مراجع لتثبيت مكانه بالرد برقم *1*.`,
          'booking-confirmed'
        )
      );
    } else {
      const visitLabel = visitType === 'new' ? 'كشف جديد' : 'مراجعة';
      outboundActions.push(
        createOutboundAction(
          phone,
          patientName,
          `✅ تم تثبيت حجزك بنجاح في *${params.settings.clinicName}* (${params.settings.doctorName}):\n\n` +
            `• الاسم: *${patientName}*\n` +
            `• رقم دورك الأساسي في الصف: *#${saved.ticketNumber}*\n` +
            `• نوع الزيارة: *${visitLabel}*\n` +
            `• ساعة الدخول المتوقعة: *${saved.expectedTimeFormatted}*\n\n` +
            `⏳ سيصلك تذكير لتأكيد الحضور قبل موعدك بـ *${reminderHours} ساعات*.\n` +
            `⚠️ _تنويه: الوقت المذكور تقديري مرن وليس قطعياً، فقد يتقدّم أو يتأخر قليلاً حسب سرعة الفحص والحالات الطارئة. أرسل كلمة (دوري) في أي وقت لمعرفة الوقت المحدّث._`,
          'booking-confirmed'
        )
      );
    }

    return {
      handled: true,
      updatedQueue: queue,
      updatedSession: { phone, clinicId: params.settings.clinicId, state: 'IDLE', updatedAt: now.toISOString() },
      outboundActions,
    };
  }

  // 7) رسالة ترحيبية جديدة (IDLE) -> إذا لم تكن رداً على متابعة علاجية (1/2/3)، نبدأ مسار الحجز!
  // ملاحظة: إذا كان النص 1 أو 2 أو 3 في حالة IDLE نتركه ليمر إلى محرك المتابعة العلاجية أولاً
  if (['1', '2', '3'].includes(text)) {
    return {
      handled: false,
      updatedQueue: queue,
      updatedSession: session,
      outboundActions: [],
    };
  }

  // إذا كان لدى المراجع حجز فعّال مسبقاً وأرسل رسالة عامة
  if (activeItem && ['waiting', 'confirmed'].includes(activeItem.status)) {
    outboundActions.push(
      createOutboundAction(
        phone,
        activeItem.patientName,
        `أهلاً *${activeItem.patientName}* في *${params.settings.clinicName}*.\n` +
          `لديك حجز فعّال برقم الدور الأساسي *#${activeItem.ticketNumber}* (الدخول التقديري: *${activeItem.expectedTimeFormatted}*).\n\n` +
          `• أرسل *دوري* لمعرفة الوقت المحدّث الآن\n` +
          `• أرسل *إلغاء* لإلغاء الموعد\n` +
          `• أو أرسل *حجز* لتسجيل مراجع آخر`,
        'status-check'
      )
    );
    return {
      handled: true,
      updatedQueue: queue,
      updatedSession: { ...session, updatedAt: now.toISOString() },
      outboundActions,
    };
  }

  // بدء الحجز الجديد بطلب الاسم الثلاثي
  outboundActions.push(
    createOutboundAction(
      phone,
      params.profileName || 'مراجعنا الكريم',
      `أهلاً بك في *${params.settings.clinicName}* — ${params.settings.doctorName} 🩺\n\n` +
        `لتثبيت دورك في الطابور الذكي وتقليل وقت انتظارك، يرجى إرسال *الاسم الثلاثي الكامل* للمريض الآن:`,
      'booking-prompt'
    )
  );

  return {
    handled: true,
    updatedQueue: queue,
    updatedSession: {
      phone,
      clinicId: params.settings.clinicId,
      state: 'BOOKING_AWAITING_NAME',
      updatedAt: now.toISOString(),
    },
    outboundActions,
  };
}

/** إرسال عرض شاغر فوري لأول شخص في قائمة الانتظار السريعة */
export function offerVacancyToTopWaitlist(
  queue: QueueItem[],
  settings: ClinicBookingSettings,
  vacatedItem: QueueItem
): { updatedQueue: QueueItem[]; action: OutboundWhatsAppAction } | null {
  const firstWaitlist = queue.find((q) => q.status === 'waitlist');
  if (!firstWaitlist) return null;

  const text =
    `⚡ *فرصة شاغر عاجل في ${settings.clinicName}!*\n` +
    `أهلاً *${firstWaitlist.patientName}*، توفر الآن موعد شاغر برقم *#${vacatedItem.ticketNumber}* (الساعة التقديرية: *${vacatedItem.expectedTimeFormatted}*).\n\n` +
    `لتثبيت الموعد باسمك فوراً أرسل الرقم *1* الآن (أو *2* للاعتذار).`;

  return {
    updatedQueue: queue,
    action: createOutboundAction(firstWaitlist.patientPhone, firstWaitlist.patientName, text, 'waitlist-offer'),
  };
}

/**
 * الفحص الآلي الدوري (Sweep):
 * 1. يرسل تذكير تأكيد الحضور قبل الموعد بـ (2 / 3 / 4 ساعات) حسب إعداد العيادة.
 * 2. ينقل تلقائياً من انتهت مهلة تأكيده (مثلاً 40 دقيقة) إلى قائمة المتأخرين المرنة ويعرض الشاغر على قائمة الانتظار السريعة.
 */
export function runBookingAutomationSweep(params: {
  queue: QueueItem[];
  settings: ClinicBookingSettings;
  now?: Date;
}): {
  updatedQueue: QueueItem[];
  outboundActions: OutboundWhatsAppAction[];
  remindedCount: number;
  autoReplacedCount: number;
} {
  const now = params.now || new Date();
  const nowMs = now.getTime();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let queue = recalculateDynamicQueue([...params.queue], params.settings, now);
  const outboundActions: OutboundWhatsAppAction[] = [];
  let remindedCount = 0;
  let autoReplacedCount = 0;

  // 1) فحص انتهاء مهلة التأكيد للاستبدال التلقائي
  if (params.settings.autoReplacementEnabled) {
    const expiredItems = queue.filter(
      (q) =>
        q.status === 'awaiting-confirmation' &&
        q.confirmationDeadline &&
        nowMs > new Date(q.confirmationDeadline).getTime()
    );

    for (const expired of expiredItems) {
      queue = queue.map((q) => (q.id === expired.id ? { ...q, status: 'latecomer' } : q));
      autoReplacedCount++;

      outboundActions.push(
        createOutboundAction(
          expired.patientPhone,
          expired.patientName,
          `تنبيه من *${params.settings.clinicName}*: انتهت مهلة تأكيد الحضور (${params.settings.confirmationGraceMinutes} دقيقة) للموعد رقم *#${expired.ticketNumber}*.\nتم نقل حجزك إلى *قائمة المتأخرين المرنة*، وعند حضورك للعيادة سيتم إدراجك في أقرب وقت متاح.`,
          'moved-to-latecomers'
        )
      );

      const offer = offerVacancyToTopWaitlist(queue, params.settings, expired);
      if (offer) {
        queue = offer.updatedQueue;
        outboundActions.push(offer.action);
      }
    }
  }

  queue = recalculateDynamicQueue(queue, params.settings, now);

  // 2) إرسال تذكير التأكيد المسبق قبل الموعد بـ reminderLeadMinutes (افتراضياً 180 دقيقة = 3 ساعات)
  queue = queue.map((item) => {
    if (item.status !== 'waiting') return item;
    const slotMinutes = hhmmToMinutes(item.expectedStartTime);
    const diffMinutes = slotMinutes - nowMinutes;

    if (diffMinutes > 0 && diffMinutes <= params.settings.reminderLeadMinutes) {
      const deadline = new Date(nowMs + params.settings.confirmationGraceMinutes * 60 * 1000).toISOString();
      remindedCount++;

      outboundActions.push(
        createOutboundAction(
          item.patientPhone,
          item.patientName,
          `⏰ *تذكير تأكيد الحضور — ${params.settings.clinicName}*\n` +
            `أهلاً *${item.patientName}*، موعدك التقديري اليوم الساعة *${item.expectedTimeFormatted}* (رقم دورك الأساسي: *#${item.ticketNumber}*).\n\n` +
            `يرجى الرد خلال *${params.settings.confirmationGraceMinutes} دقيقة* لتثبيت دورك:\n` +
            `*1* — مؤكد (سأحضر في الموعد)\n` +
            `*2* — اعتذار / تأجيل`,
          'arrival-reminder'
        )
      );

      return {
        ...item,
        status: 'awaiting-confirmation',
        reminderSentAt: now.toISOString(),
        confirmationDeadline: deadline,
      };
    }

    return item;
  });

  return {
    updatedQueue: queue,
    outboundActions,
    remindedCount,
    autoReplacedCount,
  };
}

/** توليد رسائل واتساب الجماعية لتأجيل مواعيد اليوم إلى يوم آخر */
export function buildBulkPostponementMessages(params: {
  queue: QueueItem[];
  settings: ClinicBookingSettings;
  newDayLabel: string;
  reasonNote?: string;
}): OutboundWhatsAppAction[] {
  const activeStatuses = new Set(['waiting', 'awaiting-confirmation', 'confirmed', 'waitlist', 'latecomer']);
  const targets = params.queue.filter((q) => activeStatuses.has(q.status));

  return targets.map((item) => {
    const reasonLine = params.reasonNote?.trim() ? ` (${params.reasonNote.trim()})` : '';
    const text =
      `السلام عليكم *${item.patientName}*،\n` +
      `نعتذر منكم أشد الاعتذار من *${params.settings.clinicName}* — ${params.settings.doctorName}.\n\n` +
      `نظراً لظرف طارئ${reasonLine}، تقرر *تأجيل مواعيد اليوم* إلى يوم *${params.newDayLabel}* مع احتفاظكم الكامل بنفس رقم دوركم الأساسي (*#${item.ticketNumber}*) وأولوية الدخول.\n\n` +
      `نشكر تفهمكم وتقديركم، ونتمنى لكم دوام الصحة والعافية.`;

    return createOutboundAction(item.patientPhone, item.patientName, text, 'bulk-postponement');
  });
}

/** توليد رسائل إشعار الإزاحة الزمنية الطارئة (+15 / +30 / +45 دقيقة) */
export function buildDelayShiftMessages(params: {
  queue: QueueItem[];
  settings: ClinicBookingSettings;
  shiftMinutes: number;
}): OutboundWhatsAppAction[] {
  const activeStatuses = new Set(['waiting', 'awaiting-confirmation', 'confirmed']);
  const targets = params.queue.filter((q) => activeStatuses.has(q.status));

  return targets.map((item) => {
    const text =
      `تنبيه من *${params.settings.clinicName}*:\n` +
      `أهلاً *${item.patientName}*، نظراً لوجود حالة طارئة في غرفة الفحص، طرأ تأخير بمقدار *${params.shiftMinutes} دقيقة* على جدول اليوم.\n` +
      `• رقم دورك الأساسي: *#${item.ticketNumber}*\n` +
      `• ساعة الدخول التقديرية المحدّثة: *${item.expectedTimeFormatted}*\n\n` +
      `نعتذر عن هذا التأخير ونقدر تفهمكم.`;

    return createOutboundAction(item.patientPhone, item.patientName, text, 'delay-shift');
  });
}
