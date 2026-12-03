import fs from 'node:fs';
import path from 'node:path';

const LEGACY_PATHS = [
  // ملفات نظام التراخيص القديم المكرر
  'src/app/api/super-admin/route.ts',
  'src/lib/super-admin-store.ts',
  'src/components/SuperAdminOwnerModal.tsx',

  // نسخ مكررة من النوافذ المنبثقة
  'src/components/ClinicalCalculatorsModal.tsx',
  'src/components/ai/VoiceFullReportModal.tsx',
  'src/components/print/PrescriptionPreviewModal.tsx',
  'src/components/print/PrescriptionPrintStudio.tsx',

  // مكونات قديمة تم استبدالها بالواجهة الحديثة
  'src/components/DynamicQueueBoard.tsx',
  'src/components/InteractiveAnatomyStudio.tsx',
  'src/components/specialty/Anatomy3DModelsBuilder.ts',
  'src/components/ai/LiveClinicalCopilotWidget.tsx',
  'src/components/ai/MedicalAiChatbot.tsx',
  'src/components/patient/PatientContextDrawer.tsx',
  'src/components/onboarding/ClinicOnboardingModal.tsx',
  'src/config/specialties.ts',

  // مجلد مساحة العمل القديم
  'src/components/workspace',
];

const rootDir = process.cwd();
let removedCount = 0;

for (const relPath of LEGACY_PATHS) {
  const fullPath = path.join(rootDir, relPath);
  if (fs.existsSync(fullPath)) {
    fs.rmSync(fullPath, { recursive: true, force: true });
    console.log(`✔ تم حذف الملف/المجلد المهجور: ${relPath}`);
    removedCount++;
  }
}

console.log(
  `\nاكتمل التنظيف بنجاح! إجمالي العناصر المحذوفة: ${removedCount}`
);
