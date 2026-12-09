// The privacy notice a patient accepts before the portal shows anything.
// Changing the text needs a new version, so every patient accepts it again.

export const PORTAL_NOTICE_VERSION = '2026-12-09';

export const PORTAL_NOTICE = {
  ar: [
    'تعرض هذه البوابة ما قررت عيادتك نشره لك فقط: مواعيدك، فواتيرك وإيصالاتك، بطاقة لقاحات الطفل، وملخصات الزيارات التي أتاحها الطبيب.',
    'تُحفظ هذه البيانات على خادم LOGOS على الإنترنت ما دامت العيادة تنشرها، ويمكن للعيادة سحب أي منها في أي وقت فتُحذف من البوابة.',
    'الدخول برقم هاتفك ورمز يصلك على واتساب. أي شخص يستطيع قراءة رسائل واتساب على هذا الرقم يستطيع رؤية هذه البيانات.',
    'طلبات الحجز والإلغاء تصل إلى العيادة وتُنفّذ بقواعدها؛ لا يُعدّ الموعد مؤكداً حتى يظهر في قائمة مواعيدك.',
    'لا تُستخدم بياناتك في البوابة لأي غرض آخر. لأي تصحيح أو حذف تواصل مع عيادتك.',
  ],
  en: [
    'This portal shows only what your clinic chose to publish for you: your appointments, invoices and receipts, a child’s vaccination card, and visit summaries your doctor released.',
    'This data is kept on the LOGOS server on the internet for as long as the clinic publishes it; the clinic can withdraw any item at any time and it is then deleted from the portal.',
    'You sign in with your phone number and a code sent to you on WhatsApp. Anyone who can read WhatsApp messages on this number can see this data.',
    'Booking and cancellation requests go to the clinic and follow its rules; an appointment is confirmed only when it appears in your appointments.',
    'Your portal data is not used for anything else. For corrections or deletion, contact your clinic.',
  ],
} as const;
