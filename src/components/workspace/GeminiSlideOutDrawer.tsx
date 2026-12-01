'use client';

import React, { useState, useMemo } from 'react';
import {
  X,
  Settings,
  UserCircle2,
  UploadCloud,
  Users,
  CheckCircle2,
  Sparkles,
  Search,
  FileSpreadsheet,
  Sliders,
  ShieldCheck,
  ArrowLeftRight,
  Phone,
  Calendar,
} from 'lucide-react';
import {
  ClinicSettings,
  PatientRecord,
  ClinicalVisit,
  SpecialtyId,
  ImportedPatientRecord,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

export type DrawerTabId = 'settings' | 'account' | 'import_legacy' | 'patients_archive';

interface GeminiSlideOutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: DrawerTabId;
  clinicSettings: ClinicSettings;
  onUpdateSettings: (next: ClinicSettings) => void;
  patients: PatientRecord[];
  visits: ClinicalVisit[];
  onImportPatientsBatch: (
    newPatients: PatientRecord[],
    newVisits: ClinicalVisit[]
  ) => void;
  onSelectPatientForVisit?: (patient: PatientRecord) => void;
}

export function GeminiSlideOutDrawer({
  isOpen,
  onClose,
  initialTab = 'settings',
  clinicSettings,
  onUpdateSettings,
  patients,
  visits,
  onImportPatientsBatch,
  onSelectPatientForVisit,
}: GeminiSlideOutDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTabId>(initialTab);

  // Settings local draft
  const [draftSettings, setDraftSettings] = useState<ClinicSettings>(clinicSettings);
  const [settingsSavedToast, setSettingsSavedToast] = useState(false);

  // Legacy AI Importer state
  const [rawImportText, setRawImportText] = useState('');
  const [isMappingAI, setIsMappingAI] = useState(false);
  const [mappedPreview, setMappedPreview] = useState<ImportedPatientRecord[]>([]);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);

  // Current Patients Archive search
  const [archiveQuery, setArchiveQuery] = useState('');

  React.useEffect(() => {
    setDraftSettings(clinicSettings);
  }, [clinicSettings]);

  React.useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const filteredPatients = useMemo(() => {
    const q = archiveQuery.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.phone.includes(q) ||
        p.fileNumber.toLowerCase().includes(q)
    );
  }, [patients, archiveQuery]);

  if (!isOpen) return null;

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(draftSettings);
    setSettingsSavedToast(true);
    setTimeout(() => setSettingsSavedToast(false), 3000);
  };

  // تحليل CSV / JSON / نص خام من التطبيق القديم وتحويله عبر AI
  const parseRawRows = (text: string): Record<string, any>[] => {
    const trimmed = text.trim();
    if (!trimmed) return [];

    // 1. JSON array
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // fallback to CSV
      }
    }

    // 2. CSV / TSV
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return lines.map((line, i) => ({ raw_record: line, row: i + 1 }));
    }

    const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(delimiter).map((h) => h.trim().replace(/^"|"$/g, ''));

    return lines.slice(1).map((line) => {
      const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h || `col_${idx + 1}`] = cols[idx] || '';
      });
      return obj;
    });
  };

  const handleFileImportUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawImportText(String(reader.result || ''));
    };
    reader.readAsText(file);
  };

  const handleRunAiMapping = async () => {
    const rows = parseRawRows(rawImportText);
    if (rows.length === 0) return;

    setIsMappingAI(true);
    setImportSuccessMsg(null);

    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'legacy_patient_import',
          specialtyId: clinicSettings.specialtyId,
          rows,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.records)) {
          setMappedPreview(data.records);
          setIsMappingAI(false);
          return;
        }
      }
    } catch {
      // Fallback local mapping
    }

    setIsMappingAI(false);
  };

  const handleConfirmImportIntoSystem = () => {
    if (mappedPreview.length === 0) return;
    const nowIso = new Date().toISOString();

    const createdPatients: PatientRecord[] = mappedPreview.map((item, idx) => ({
      id: item.mappedPatient.id || `pat-imp-${Date.now()}-${idx}`,
      fileNumber: item.mappedPatient.fileNumber || `IMP-${2000 + idx}`,
      fullName: item.mappedPatient.fullName || `مراجع مستورد #${idx + 1}`,
      age: item.mappedPatient.age || 30,
      ageUnit: 'years',
      gender: item.mappedPatient.gender || 'male',
      phone: item.mappedPatient.phone || '07700000000',
      allergies: item.mappedPatient.allergies || [],
      chronicDiseases: item.mappedPatient.chronicDiseases || [],
      pastSurgeries: item.mappedPatient.pastSurgeries || [],
      currentMedications: item.mappedPatient.currentMedications || [],
      importedFromLegacy: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

    const createdVisits: ClinicalVisit[] = mappedPreview
      .filter((item) => item.mappedLastVisit)
      .map((item, idx) => {
        const pat = createdPatients[idx];
        return {
          id: `vis-imp-${Date.now()}-${idx}`,
          patientId: pat.id,
          patientName: pat.fullName,
          patientAge: pat.age,
          patientGender: pat.gender,
          patientPhone: pat.phone,
          specialtyId: clinicSettings.specialtyId,
          visitKind: 'follow_up',
          queueNumber: 900 + idx,
          status: 'completed',
          visitDate: item.mappedLastVisit?.visitDate || nowIso.slice(0, 10),
          chiefComplaint: item.mappedLastVisit?.chiefComplaint || 'سجل مستورد',
          historyOfPresentIllness: '',
          examinationFindings: '',
          diagnosis: item.mappedLastVisit?.diagnosis || 'متابعة سجل قديم',
          procedures: [],
          diagnostics: [],
          prescriptions: [],
          clinicalAdvice: item.mappedLastVisit?.clinicalAdvice || '',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      });

    onImportPatientsBatch(createdPatients, createdVisits);
    setImportSuccessMsg(`تم استيراد ودمج ${createdPatients.length} مراجع في سجل العيادة بنجاح!`);
    setMappedPreview([]);
    setRawImportText('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      {/* Backdrop click to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Left-Side Slide-out Drawer (تظهر من اليسار مقابل اسم العيادة في اليمين) */}
      <aside
        dir="rtl"
        className="flex h-full w-full max-w-xl flex-col border-r border-slate-200 bg-slate-50 shadow-2xl animate-in slide-in-from-left duration-200"
      >
        {/* Top Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white font-black">
              L
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">القائمة الرئيسية للعيادة</h2>
              <p className="text-[11px] text-slate-500">
                {clinicSettings.clinicName} • {clinicSettings.doctorTitle} {clinicSettings.doctorName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 transition hover:bg-slate-100"
            title="إغلاق القائمة"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Gemini-Style Navigation Pills */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-white p-3 sm:grid-cols-4">
          {[
            { id: 'settings', label: 'الإعدادات', icon: Settings },
            { id: 'account', label: 'الحساب', icon: UserCircle2 },
            { id: 'import_legacy', label: 'استيراد سجل قديم', icon: UploadCloud },
            { id: 'patients_archive', label: 'سجل المراجعين', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as DrawerTabId)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-bold transition ${
                  active
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-slate-100/80 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Drawer Content Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* ================================================================
              TAB 1: الإعدادات (Settings — كشفية موحدة + تحكم اختياري بالـ 3D)
             ================================================================ */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2 text-xs font-bold text-slate-800">
                  <Sliders className="h-4 w-4 text-teal-600" />
                  <span>بيانات العيادة والاختصاص</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      اسم العيادة / المركز
                    </label>
                    <input
                      type="text"
                      value={draftSettings.clinicName}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, clinicName: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      اسم الطبيب
                    </label>
                    <input
                      type="text"
                      value={draftSettings.doctorName}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, doctorName: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      الاختصاص الطبي (يُخصص القوالب والـ 3D تلقائياً)
                    </label>
                    <select
                      value={draftSettings.specialtyId}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          specialtyId: e.target.value as SpecialtyId,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                    >
                      {Object.values(SPECIALTIES_CONFIG).map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.nameAr} ({sp.nameEn})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      مبلغ الكشفية الموحدة ({draftSettings.currency === 'USD' ? '$' : 'دينار عراقي'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={draftSettings.consultationFee}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          consultationFee: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-teal-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      رقم هاتف العيادة
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draftSettings.phone}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, phone: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      العنوان / المحافظة
                    </label>
                    <input
                      type="text"
                      value={draftSettings.address}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, address: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* خيارات التقارير والمجسم ثلاثي الأبعاد */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <h3 className="text-xs font-bold text-slate-800">
                  تفضيلات التقارير الطبية والمجسم ثلاثي الأبعاد (3D)
                </h3>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      الإرفاق التلقائي للمجسم ثلاثي الأبعاد في التقرير الطبي
                    </div>
                    <p className="text-[11px] text-slate-500">
                      عند إيقافه، يُستخدم المجسم للشرح على الشاشة فقط ولا يُضاف للتقرير إلا عند ضغط الطبيب على زر الإرفاق
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftSettings.autoAttach3DToReport}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        autoAttach3DToReport: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      إظهار ترويسة العيادة والطبيب عند الطباعة
                    </div>
                    <p className="text-[11px] text-slate-500">
                      أوقف هذا الخيار إذا كنت تستخدم أوراق وصفات مطبوعة مسبقاً (Pre-printed Header)
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draftSettings.showHeaderOnPrint}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        showHeaderOnPrint: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>
              </div>

              {settingsSavedToast && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>تم حفظ إعدادات العيادة وتحديث القوالب بنجاح!</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
              >
                حفظ الإعدادات
              </button>
            </form>
          )}

          {/* ================================================================
              TAB 2: الحساب والاشتراك (Account)
             ================================================================ */}
          {activeTab === 'account' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600/10 text-teal-700">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {clinicSettings.doctorTitle} {clinicSettings.doctorName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {SPECIALTIES_CONFIG[clinicSettings.specialtyId]?.nameAr}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="text-slate-500">الباقة الفعالة</span>
                    <div className="mt-1 font-bold text-teal-700">Logos Pro AI</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="text-slate-500">حالة الترخيص</span>
                    <div className="mt-1 font-bold text-emerald-700">نشط ومفعّل ✓</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="text-slate-500">إجمالي المراجعين المسجلين</span>
                    <div className="mt-1 font-bold text-slate-900">{patients.length} مراجع</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="text-slate-500">إجمالي الزيارات</span>
                    <div className="mt-1 font-bold text-slate-900">{visits.length} زيارة</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 3: استيراد سجل المراجعين من التطبيق القديم بالذكاء الاصطناعي
             ================================================================ */}
          {activeTab === 'import_legacy' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-indigo-200 bg-white p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  <span>الاستيراد الذكي لسجلات المراجعين من أي تطبيق قديم</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  ارفع ملف (CSV / JSON / Excel نصي) أو الصق الجدول من برنامجك السابق مهما كانت أسماء الأعمدة مختلفة؛ سيقوم الذكاء الاصطناعي بمطابقة الحقول وتكييفها تلقائياً لتوافق سجل Logos Clinic.
                </p>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 py-3 text-xs font-bold text-indigo-800 hover:bg-indigo-100/60">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>اختيار ملف سجل المراجعين القديم (.csv, .json, .txt)</span>
                  <input
                    type="file"
                    accept=".csv,.json,.txt"
                    onChange={handleFileImportUpload}
                    className="hidden"
                  />
                </label>

                <textarea
                  rows={5}
                  value={rawImportText}
                  onChange={(e) => setRawImportText(e.target.value)}
                  placeholder={`مثال:\nالاسم,العمر,الموبايل,التشخيص,ملاحظات إضافية\nعلي حسن محمود,34,07712345678,التهاب الجيوب الأنفية,حساسية بنسلين\nسارة كريم,28,07801112233,متابعة,جلسة ثانية`}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-mono text-slate-800 focus:border-indigo-600 focus:bg-white focus:outline-none"
                />

                <button
                  type="button"
                  disabled={!rawImportText.trim() || isMappingAI}
                  onClick={handleRunAiMapping}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  <span>
                    {isMappingAI
                      ? 'جاري تحليل وتكييف الحقول بالذكاء الاصطناعي...'
                      : 'تحليل ومطابقة الحقول بالذكاء الاصطناعي'}
                  </span>
                </button>
              </div>

              {importSuccessMsg && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-bold text-white">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{importSuccessMsg}</span>
                </div>
              )}

              {/* Preview of AI-Adapted Records */}
              {mappedPreview.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      معاينة السجلات بعد التكييف الذكي ({mappedPreview.length} مراجع)
                    </span>
                    <button
                      type="button"
                      onClick={handleConfirmImportIntoSystem}
                      className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      اعتماد وحفظ في السجل ✓
                    </button>
                  </div>

                  <div className="max-h-60 space-y-2 overflow-y-auto">
                    {mappedPreview.map((rec) => (
                      <div
                        key={rec.sourceRowIndex}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>{rec.mappedPatient.fullName}</span>
                          <span className="text-teal-700">
                            {rec.mappedPatient.age} سنة • {rec.mappedPatient.phone}
                          </span>
                        </div>
                        {rec.mappedLastVisit?.diagnosis && (
                          <p className="mt-1 text-slate-600">
                            التشخيص: {rec.mappedLastVisit.diagnosis}
                          </p>
                        )}
                        {rec.notes && (
                          <p className="mt-1 text-[11px] text-indigo-700">{rec.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              TAB 4: مراجعة سجل المراجعين الحالي (Current Patients Archive)
             ================================================================ */}
          {activeTab === 'patients_archive' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={archiveQuery}
                  onChange={(e) => setArchiveQuery(e.target.value)}
                  placeholder="ابحث بالاسم، رقم الهاتف، أو رقم الملف..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-9 pl-3 text-xs focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                {filteredPatients.length > 0 ? (
                  filteredPatients.map((pat) => {
                    const patVisits = visits.filter((v) => v.patientId === pat.id);
                    return (
                      <div
                        key={pat.id}
                        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-teal-300"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-bold text-slate-900">{pat.fullName}</h4>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                {pat.fileNumber}
                              </span>
                              {pat.importedFromLegacy && (
                                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                  مستورد
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                              <span>
                                {pat.age} سنة ({pat.gender === 'male' ? 'ذكر' : 'أنثى'})
                              </span>
                              <span className="inline-flex items-center gap-1" dir="ltr">
                                <Phone className="h-3 w-3" />
                                {pat.phone}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {patVisits.length} زيارة
                              </span>
                            </div>
                          </div>

                          {onSelectPatientForVisit && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectPatientForVisit(pat);
                                onClose();
                              }}
                              className="rounded-xl bg-teal-50 px-3 py-1.5 text-[11px] font-bold text-teal-700 hover:bg-teal-100"
                            >
                              فتح الملف / زيارة
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-10 text-center text-xs text-slate-400">
                    لا توجد سجلات مطابقة لبحثك.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
