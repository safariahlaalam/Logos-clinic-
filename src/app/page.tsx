'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
Activity,
AlertCircle,
ArrowUpRight,
Box,
Building2,
CalendarClock,
CheckCircle2,
ClipboardList,
Clock,
Download,
FileText,
Globe,
HeartPulse,
Mic,
Moon,
PanelRightClose,
PanelRightOpen,
Phone,
Pill,
Plus,
Printer,
QrCode,
Save,
Search,
Settings,
ShieldCheck,
Sparkles,
Stethoscope,
Sun,
Trash2,
Upload,
UserCheck,
UserPlus,
Users,
Wallet,
Wand2,
} from 'lucide-react';
import {
AnatomicalPinMark,
AnatomySnapshot,
ClinicExpenseRecord,
ClinicSettings,
ClinicalVisit,
DentalToothRecord,
DiagnosticOrderItem,
PatientRecord,
PrescriptionItem,
PrintDocumentMode,
PrintPaperSize,
ProcedureEntry,
QueueItem,
SpecialtyId,
ThemeMode,
UiLanguage,
} from '@/types/logos';
import {
SPECIALTIES,
getSpecialtyConfig,
normalizeSpecialtyId,
} from '@/data/specialties';
import SmartAutocompleteInput from '@/components/ui/SmartAutocompleteInput';
import DynamicClinicalCopilot from '@/components/ai/DynamicClinicalCopilot';
import ClinicFinanceDashboard from '@/components/finance/ClinicFinanceDashboard';
import SuperAdminOwnerModal from '@/components/SuperAdminOwnerModal';
// Load Three.js WebGL Studio strictly on client to prevent SSR/Hydration mismatches
const InteractiveAnatomyStudio = dynamic(
() => import('@/components/InteractiveAnatomyStudio'),
{
ssr: false,
loading: () => (
<div className="flex h-[420px] items-center justify-center rounded-2xl border border-clinic-border bg-clinic-card text-xs font-bold text-clinic-secondary">
جاري تهيئة محرك التشريح ثلاثي الأبعاد (3D WebGL Engine)...
</div>
),
}
);
type SidebarSection =
| 'consultation'
| 'queue'
| 'patients'
| 'finance'
| 'print_studio'
| 'settings';
type DoctorCoreTab = 'hx' | 'ex' | 'procedures' | 'rx_plan' | 'anatomy_3d';
const STORAGE_KEYS = {
settings: 'logos_clinic_settings_v2',
patients: 'logos_clinic_patients_v2',
visits: 'logos_clinic_visits_v2',
queue: 'logos_clinic_queue_v2',
expenses: 'logos_clinic_expenses_v2',
};
const DEFAULT_SETTINGS: ClinicSettings = {
clinicName: 'عيادة LOGOS التخصصية الذكية',
clinicNameEn: 'LOGOS Precision Medical Clinic',
doctorName: 'د. سيف الدين الكاظمي',
doctorNameEn: 'Dr. Saif Al-Kadhimi',
doctorTitle: 'أخصائي الأمراض الباطنية والقلبية',
doctorTitleEn: 'Specialist in Internal Medicine',
specialtyId: 'internal_medicine',
licenseNumber: 'IRQ-MED-2026-8841',
phone: '07701234567',
whatsappPhone: '07701234567',
address: 'بغداد — شارع الأطباء — مجمع النخبة الطبي',
city: 'بغداد',
currency: 'IQD',
consultationFee: 25000,
autoAttach3DToReport: true,
showHeaderOnPrint: true,
whatsappBookingEnabled: true,
workingDays: [0, 1, 2, 3, 4, 6],
shiftStart: '15:00',
shiftEnd: '21:00',
slotDurationMinutes: 15,
language: 'ar',
themeMode: 'light',
copilotEnabled: true,
copilotAutoSuggest: true,
defaultPrintMode: 'prescription_only',
printDesign: {
templateStyle: 'executive_teal',
primaryColor: '#0F766E',
accentColor: '#0284C7',
arabicFont: 'IBM Plex Sans Arabic',
englishFont: 'Inter',
prescriptionPaperSize: 'A5',
reportPaperSize: 'A4',
headerLayout: 'split_bilingual',
showLogo: true,
showWatermark: true,
showDoctorSignature: true,
showDoctorStamp: true,
showQrCode: true,
includeAnatomySnapshotOnReport: true,
},
};
export default function LogosClinicWorkspacePage() {
// Hydration Guard
const [mounted, setMounted] = useState(false);
// Navigation & Layout State
const [sidebarOpen, setSidebarOpen] = useState(true);
const [activeSection, setActiveSection] = useState<SidebarSection>('consultation');
const [doctorTab, setDoctorTab] = useState<DoctorCoreTab>('hx');
const [staffRole, setStaffRole] = useState<'doctor' | 'reception'>('doctor');
const [ownerModalOpen, setOwnerModalOpen] = useState(false);
// Core Persisted Collections
const [settings, setSettings] = useState<ClinicSettings>(DEFAULT_SETTINGS);
const [patients, setPatients] = useState<PatientRecord[]>([]);
const [visits, setVisits] = useState<ClinicalVisit[]>([]);
const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
const [expenses, setExpenses] = useState<ClinicExpenseRecord[]>([]);
// Active Consultation State
const [activePatientId, setActivePatientId] = useState<string>('');
const [activeQueueTicketId, setActiveQueueTicketId] = useState<string | null>(null);
const [chiefComplaint, setChiefComplaint] = useState('');
const [historyOfPresentIllness, setHistoryOfPresentIllness] = useState('');
const [vitalSigns, setVitalSigns] = useState<{
bp: string;
hr: string;
temp: string;
spo2: string;
rr: string;
rbs: string;
weight: string;
height: string;
}>({
bp: '',
hr: '',
temp: '',
spo2: '',
rr: '',
rbs: '',
weight: '',
height: '',
});
const [examinationFindings, setExaminationFindings] = useState('');
const [diagnosis, setDiagnosis] = useState('');
const [procedures, setProcedures] = useState<ProcedureEntry[]>([]);
const [diagnostics, setDiagnostics] = useState<DiagnosticOrderItem[]>([]);
const [prescriptions, setPrescriptions] = useState<PrescriptionItem[]>([]);
const [clinicalAdvice, setClinicalAdvice] = useState('');
const [nextFollowUpDate, setNextFollowUpDate] = useState('');
const [anatomyPins, setAnatomyPins] = useState<AnatomicalPinMark[]>([]);
const [anatomySnapshots, setAnatomySnapshots] = useState<AnatomySnapshot[]>([]);
const [dentalChart, setDentalChart] = useState<DentalToothRecord[]>([]);
const [consultationFeeOverride, setConsultationFeeOverride] = useState<number>(25000);
// Manual Rx & Diagnostic Mini-Form State
const [rxDrug, setRxDrug] = useState('');
const [rxDosage, setRxDosage] = useState('');
const [rxFreq, setRxFreq] = useState('BID (مرتين يومياً)');
const [rxDuration, setRxDuration] = useState('7 days');
const [rxInstructions, setRxInstructions] = useState('');
const [diagType, setDiagType] = useState<'lab' | 'radiology' | 'pathology'>('lab');
const [diagName, setDiagName] = useState('');
const [diagUrgency, setDiagUrgency] = useState<'routine' | 'urgent'>('routine');
// AI Voice Scribe Modal/Bar State
const [scribeOpen, setScribeOpen] = useState(false);
const [scribeTranscript, setScribeTranscript] = useState('');
const [scribeLoading, setScribeLoading] = useState(false);
const [isRecordingVoice, setIsRecordingVoice] = useState(false);
const recognitionRef = useRef<unknown>(null);
// Reception Queue & New Patient Form State
const [qPatientName, setQPatientName] = useState('');
const [qPatientPhone, setQPatientPhone] = useState('');
const [qPatientAge, setQPatientAge] = useState('35');
const [qPatientGender, setQPatientGender] = useState<'male' | 'female'>('male');
const [qVisitType, setQVisitType] = useState<'new' | 'follow-up'>('new');
const [qAllergies, setQAllergies] = useState('');
const [qIsPregnant, setQIsPregnant] = useState(false);
const [qEgfr, setQEgfr] = useState('');
// Patients Directory Search
const [patientSearch, setPatientSearch] = useState('');
// Print Studio State
const [printMode, setPrintMode] = useState<PrintDocumentMode>('prescription_only');
const [paperSize, setPaperSize] = useState<PrintPaperSize>('A5');
// Toast Notification
const [toastMsg, setToastMsg] = useState<string | null>(null);
const showToast = useCallback((msg: string) => {
setToastMsg(msg);
setTimeout(() => {
setToastMsg((prev) => (prev === msg ? null : prev));
}, 3200);
}, []);
// Load Persisted State Safely After Mount
useEffect(() => {
setMounted(true);
try {
const savedSettings = localStorage.getItem(STORAGE_KEYS.settings);
let loadedSettings = DEFAULT_SETTINGS;
if (savedSettings) {
loadedSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) };
loadedSettings.specialtyId = normalizeSpecialtyId(loadedSettings.specialtyId);
setSettings(loadedSettings);
setConsultationFeeOverride(loadedSettings.consultationFee || 25000);
}
const nowIso = new Date().toISOString();
const todayStr = nowIso.slice(0, 10);
const savedPatients = localStorage.getItem(STORAGE_KEYS.patients);
if (savedPatients) {
const parsedP: PatientRecord[] = JSON.parse(savedPatients);
setPatients(parsedP);
if (parsedP[0]) setActivePatientId(parsedP[0].id);
} else {
const seedPatients: PatientRecord[] = [
{
id: 'pat-001',
fileNumber: 'LG-1001',
fullName: 'أحمد كريم الجبوري',
age: 48,
gender: 'male',
phone: '07712345678',
address: 'بغداد — المنصور',
bloodGroup: 'O+',
allergies: ['Penicillin'],
chronicDiseases: ['Hypertension', 'Type 2 Diabetes'],
pastSurgeries: [],
currentMedications: ['Metformin 500 mg', 'Amlodipine 5 mg'],
createdAt: nowIso,
updatedAt: nowIso,
},
{
id: 'pat-002',
fileNumber: 'LG-1002',
fullName: 'سارة محمود العبيدي',
age: 29,
gender: 'female',
phone: '07812345678',
address: 'بغداد — الكرادة',
bloodGroup: 'A+',
isPregnant: true,
allergies: [],
chronicDiseases: [],
pastSurgeries: [],
currentMedications: ['Folic Acid 5 mg'],
createdAt: nowIso,
updatedAt: nowIso,
},
];
setPatients(seedPatients);
setActivePatientId(seedPatients[0].id);
localStorage.setItem(STORAGE_KEYS.patients, JSON.stringify(seedPatients));
}
const savedQueue = localStorage.getItem(STORAGE_KEYS.queue);
if (savedQueue) {
setQueueItems(JSON.parse(savedQueue));
} else {
const seedQueue: QueueItem[] = [
{
id: 'q-101',
ticketNumber: 1,
patientName: 'أحمد كريم الجبوري',
patientPhone: '07712345678',
visitType: 'new',
status: 'in-progress',
feeAmount: loadedSettings.consultationFee,
bookedAt: nowIso,
expectedStartTime: nowIso,
expectedTimeFormatted: '04:00 PM',
estimatedWaitMinutes: 0,
source: 'reception',
notes: 'متابعة ضغط وسكري + ألم شرسوفي',
},
{
id: 'q-102',
ticketNumber: 2,
patientName: 'سارة محمود العبيدي',
patientPhone: '07812345678',
visitType: 'follow-up',
status: 'waiting',
feeAmount: Math.round(loadedSettings.consultationFee * 0.5),
bookedAt: nowIso,
expectedStartTime: nowIso,
expectedTimeFormatted: '04:20 PM',
estimatedWaitMinutes: 15,
source: 'whatsapp-bot',
notes: 'حامل — فحص دوري',
},
];
setQueueItems(seedQueue);
setActiveQueueTicketId('q-101');
localStorage.setItem(STORAGE_KEYS.queue, JSON.stringify(seedQueue));
}
const savedVisits = localStorage.getItem(STORAGE_KEYS.visits);
if (savedVisits) {
setVisits(JSON.parse(savedVisits));
}
const savedExpenses = localStorage.getItem(STORAGE_KEYS.expenses);
if (savedExpenses) {
setExpenses(JSON.parse(savedExpenses));
} else {
const seedExpenses: ClinicExpenseRecord[] = [
{
id: 'exp-1',
title: 'مستلزمات ومستهلكات طبية للعيادة',
category: 'consumables',
amount: 120000,
date: todayStr,
},
];
setExpenses(seedExpenses);
localStorage.setItem(STORAGE_KEYS.expenses, JSON.stringify(seedExpenses));
}
} catch {
// ignore storage errors
}
}, []);
// Persist Helpers
const updateSettings = (patch: Partial<ClinicSettings>) => {
setSettings((prev) => {
const next = { ...prev, ...patch };
try {
localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(next));
if (patch.themeMode) {
localStorage.setItem('logos_theme_mode', patch.themeMode);
const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
if (
patch.themeMode === 'dark' ||
(patch.themeMode === 'system' && prefersDark)
) {
document.documentElement.classList.add('dark');
} else {
document.documentElement.classList.remove('dark');
}
}
if (patch.language) {
localStorage.setItem('logos_ui_lang', patch.language);
document.documentElement.lang = patch.language;
document.documentElement.dir = patch.language === 'en' ? 'ltr' : 'rtl';
}
} catch {
// ignore
}
return next;
});
};
const persistPatients = (next: PatientRecord[]) => {
setPatients(next);
try {
localStorage.setItem(STORAGE_KEYS.patients, JSON.stringify(next));
} catch {
// ignore
}
};
const persistVisits = (next: ClinicalVisit[]) => {
setVisits(next);
try {
localStorage.setItem(STORAGE_KEYS.visits, JSON.stringify(next));
} catch {
// ignore
}
};
const persistQueue = (next: QueueItem[]) => {
setQueueItems(next);
try {
localStorage.setItem(STORAGE_KEYS.queue, JSON.stringify(next));
} catch {
// ignore
}
};
const persistExpenses = (next: ClinicExpenseRecord[]) => {
setExpenses(next);
try {
localStorage.setItem(STORAGE_KEYS.expenses, JSON.stringify(next));
} catch {
// ignore
}
};
const currentSpecialty = useMemo(
() => getSpecialtyConfig(settings.specialtyId),
[settings.specialtyId]
);
const activePatient = useMemo(
() => patients.find((p) => p.id === activePatientId) || patients[0] || null,
[patients, activePatientId]
);
// Calculated BMI from Vitals
const calculatedBmi = useMemo(() => {
const w = parseFloat(vitalSigns.weight);
const hCm = parseFloat(vitalSigns.height);
if (!w || !hCm || hCm < 40) return null;
const hM = hCm / 100;
return (w / (hM * hM)).toFixed(1);
}, [vitalSigns.weight, vitalSigns.height]);
// Total Visit Billing (Base Consultation Fee + Special Procedures)
const totalVisitBill = useMemo(() => {
const procSum = procedures.reduce((sum, p) => sum + (Number(p.fee) || 0), 0);
return (Number(consultationFeeOverride) || 0) + procSum;
}, [consultationFeeOverride, procedures]);
// Reset Consultation Form for New Patient
const resetConsultationEditor = useCallback(
(patient?: PatientRecord | null) => {
setChiefComplaint('');
setHistoryOfPresentIllness('');
setVitalSigns({
bp: '',
hr: '',
temp: '',
spo2: '',
rr: '',
rbs: '',
weight: patient?.latestWeightKg ? String(patient.latestWeightKg) : '',
height: '',
});
setExaminationFindings('');
setDiagnosis('');
setProcedures([]);
setDiagnostics([]);
setPrescriptions([]);
setClinicalAdvice('');
setNextFollowUpDate('');
setAnatomyPins([]);
setAnatomySnapshots([]);
setDentalChart([]);
setConsultationFeeOverride(settings.consultationFee || 25000);
},
[settings.consultationFee]
);
// Call Queue Ticket into Doctor Consultation Room
const handleCallTicketToDoctor = (ticket: QueueItem) => {
const updatedQueue = queueItems.map((q) =>
q.id === ticket.id
? { ...q, status: 'in-progress' as const }
: q.status === 'in-progress'
? { ...q, status: 'waiting' as const }
: q
);
persistQueue(updatedQueue);
setActiveQueueTicketId(ticket.id);
// Find or create matching patient record
let matched = patients.find(
(p) =>
p.fullName.trim() === ticket.patientName.trim() ||
(ticket.patientPhone && p.phone === ticket.patientPhone)
);
if (!matched) {
const nowIso = new Date().toISOString();
matched = {
id: `pat-${Date.now()}`,
fileNumber: `LG-${1000 + patients.length + 1}`,
fullName: ticket.patientName,
age: 35,
gender: 'male',
phone: ticket.patientPhone || '',
allergies: [],
chronicDiseases: [],
pastSurgeries: [],
currentMedications: [],
createdAt: nowIso,
updatedAt: nowIso,
};
persistPatients([matched, ...patients]);
}
setActivePatientId(matched.id);
resetConsultationEditor(matched);
if (ticket.notes) {
setChiefComplaint(ticket.notes);
}
setConsultationFeeOverride(
ticket.feeAmount !== undefined ? ticket.feeAmount : settings.consultationFee
);
setActiveSection('consultation');
setDoctorTab('hx');
showToast(⁠تم إدخال المريض (${ticket.patientName}) إلى غرفة الفحص⁠);
};
// Add New Patient & Ticket from Reception Queue
const handleRegisterQueuePatient = (e: React.FormEvent) => {
e.preventDefault();
if (!qPatientName.trim()) return;
const nowIso = new Date().toISOString();
const allergiesArr = qAllergies
.split(/[,،]+/)
.map((s) => s.trim())
.filter(Boolean);
const egfrNum = qEgfr ? Number(qEgfr) : undefined;
let existing = patients.find(
(p) =>
p.fullName.trim() === qPatientName.trim() ||
(qPatientPhone.trim() && p.phone === qPatientPhone.trim())
);
if (!existing) {
existing = {
id: ⁠pat-${Date.now()}⁠,
fileNumber: ⁠LG-${1000 + patients.length + 1}⁠,
fullName: qPatientName.trim(),
age: Math.max(0, Number(qPatientAge) || 30),
gender: qPatientGender,
phone: qPatientPhone.trim(),
allergies: allergiesArr,
isPregnant: qPatientGender === 'female' ? qIsPregnant : false,
latestEgfr: Number.isFinite(egfrNum) ? egfrNum : undefined,
chronicDiseases: [],
pastSurgeries: [],
currentMedications: [],
createdAt: nowIso,
updatedAt: nowIso,
};
persistPatients([existing, ...patients]);
}
const nextTicketNum =
queueItems.reduce((max, item) => Math.max(max, item.ticketNumber), 0) + 1;
const fee =
qVisitType === 'follow-up'
? Math.round((settings.consultationFee || 25000) * 0.5)
: settings.consultationFee || 25000;
const newTicket: QueueItem = {
id: ⁠q-${Date.now()}⁠,
ticketNumber: nextTicketNum,
patientName: existing.fullName,
patientPhone: existing.phone,
visitType: qVisitType,
status: 'waiting',
feeAmount: fee,
bookedAt: nowIso,
expectedStartTime: nowIso,
expectedTimeFormatted: new Date().toLocaleTimeString('en-US', {
hour: '2-digit',
minute: '2-digit',
}),
estimatedWaitMinutes: queueItems.filter((q) => q.status === 'waiting').length * 15,
source: 'reception',
};
persistQueue([...queueItems, newTicket]);
setQPatientName('');
setQPatientPhone('');
setQAllergies('');
setQIsPregnant(false);
setQEgfr('');
showToast(⁠تم حجز التذكرة #${nextTicketNum} للمريض ${existing.fullName}⁠);
};
// Add Medication Handler
const handleAddMedication = (draft: Omit<PrescriptionItem, 'id'>) => {
if (!draft.drugName.trim()) return;
const item: PrescriptionItem = {
...draft,
id: ⁠rx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}⁠,
};
setPrescriptions((prev) => [...prev, item]);
};
// Replace Conflicting Medication (Triggered by Cute AI Copilot Auto-Fix)
const handleReplaceMedication = (
targetDrugName: string,
replacement: Omit<PrescriptionItem, 'id'>
) => {
setPrescriptions((prev) =>
prev.map((p) =>
p.drugName.toLowerCase() === targetDrugName.toLowerCase()
? { ...replacement, id: p.id }
: p
)
);
showToast(⁠تم استبدال (${targetDrugName}) بالبديل الآمن (${replacement.drugName})⁠);
};
const handleRemoveMedication = (targetDrugName: string) => {
setPrescriptions((prev) =>
prev.filter((p) => p.drugName.toLowerCase() !== targetDrugName.toLowerCase())
);
showToast(⁠تم حذف (${targetDrugName}) من الوصفة⁠);
};
// Add Diagnostic Order Handler
const handleAddDiagnostic = (draft: Omit<DiagnosticOrderItem, 'id'>) => {
if (!draft.name.trim()) return;
setDiagnostics((prev) => [
...prev,
{
...draft,
id: ⁠diag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}⁠,
},
]);
};
// Add Specialty Procedure Handler
const handleAddProcedure = (proc: Omit<ProcedureEntry, 'id'>) => {
setProcedures((prev) => [
...prev,
{
...proc,
id: ⁠proc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}⁠,
},
]);
showToast(⁠تمت إضافة الإجراء: ${proc.name}⁠);
};
// Save Completed Clinical Visit
const handleSaveVisit = () => {
if (!activePatient) {
showToast('يرجى اختيار أو تسجيل مريض أولاً.');
return;
}
const nowIso = new Date().toISOString();
const newVisit: ClinicalVisit = {
id: ⁠vis-${Date.now()}⁠,
patientId: activePatient.id,
patientName: activePatient.fullName,
patientAge: activePatient.age,
patientGender: activePatient.gender,
patientPhone: activePatient.phone,
specialtyId: settings.specialtyId,
visitKind: procedures.length > 0 ? 'procedure' : 'consultation',
queueNumber:
queueItems.find((q) => q.id === activeQueueTicketId)?.ticketNumber ||
visits.length + 1,
status: 'completed',
visitDate: nowIso.slice(0, 10),
feeCharged: consultationFeeOverride,
chiefComplaint,
historyOfPresentIllness,
vitalSigns,
examinationFindings,
diagnosis,
procedures,
diagnostics,
prescriptions,
clinicalAdvice,
nextFollowUpDate: nextFollowUpDate || undefined,
anatomyPins,
anatomySnapshots,
dentalChart,
createdAt: nowIso,
updatedAt: nowIso,
};
persistVisits([newVisit, ...visits]);
if (activeQueueTicketId) {
persistQueue(
queueItems.map((q) =>
q.id === activeQueueTicketId
? { ...q, status: 'completed' as const, feeAmount: totalVisitBill }
: q
)
);
}
showToast('تم حفظ الزيارة السريرية والفاتورة بنجاح ✓');
};
// AI Voice Scribe Integration (/api/ai-scribe)
const toggleBrowserSpeechRecognition = () => {
if (typeof window === 'undefined') return;
const SpeechRec =
(window as unknown as Record<string, unknown>).SpeechRecognition ||
(window as unknown as Record<string, unknown>).webkitSpeechRecognition;
if (!SpeechRec) {
showToast('التعرف الصوتي المباشر غير مدعوم في هذا المتصفح — يمكنك كتابة الملاحظات وسينظمها الذكاء الاصطناعي.');
return;
}
if (isRecordingVoice && recognitionRef.current) {
(recognitionRef.current as { stop: () => void }).stop();
setIsRecordingVoice(false);
return;
}
const recognition = new (SpeechRec as new () => {
lang: string;
continuous: boolean;
interimResults: boolean;
onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
onerror: () => void;
onend: () => void;
start: () => void;
stop: () => void;
})();
recognition.lang = 'ar-IQ';
recognition.continuous = true;
recognition.interimResults = true;
recognition.onresult = (event) => {
let text = '';
for (let i = 0; i < event.results.length; i++) {
text += event.results[i][0].transcript + ' ';
}
setScribeTranscript(text.trim());
};
recognition.onerror = () => setIsRecordingVoice(false);
recognition.onend = () => setIsRecordingVoice(false);
recognitionRef.current = recognition;
recognition.start();
setIsRecordingVoice(true);
};
const handleRunAiScribe = async () => {
if (!scribeTranscript.trim()) return;
setScribeLoading(true);
try {
const res = await fetch('/api/ai-scribe', {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({
transcript: scribeTranscript,
specialtyId: settings.specialtyId,
patient: activePatient,
currentVitals: vitalSigns,
}),
});
const data = await res.json();
if (data?.ok && data?.report) {
const r = data.report;
if (r.chiefComplaint) setChiefComplaint(r.chiefComplaint);
if (r.historyOfPresentIllness)
setHistoryOfPresentIllness(r.historyOfPresentIllness);
if (r.examinationFindings) setExaminationFindings(r.examinationFindings);
if (r.diagnosis) setDiagnosis(r.diagnosis);
if (r.clinicalAdvice) setClinicalAdvice(r.clinicalAdvice);
if (r.vitalSigns) {
setVitalSigns((prev) => ({ ...prev, ...r.vitalSigns }));
}
if (Array.isArray(r.prescriptions) && r.prescriptions.length > 0) {
setPrescriptions((prev) => [
...prev,
...r.prescriptions.map((m: Omit<PrescriptionItem, 'id'>, i: number) => ({
...m,
id: ⁠ai-rx-${Date.now()}-${i}⁠,
})),
]);
}
if (Array.isArray(r.diagnostics) && r.diagnostics.length > 0) {
setDiagnostics((prev) => [
...prev,
...r.diagnostics.map((d: Omit<DiagnosticOrderItem, 'id'>, i: number) => ({
...d,
type:
d.type === 'radiology' || d.type === 'pathology' ? d.type : 'lab',
id: ⁠ai-diag-${Date.now()}-${i}⁠,
})),
]);
}
setScribeOpen(false);
showToast('تم تفريغ وتنظيم الملاحظات السريرية والوصفة تلقائياً ✓');
} else {
showToast(data?.error || 'تعذر معالجة النص.');
}
} catch {
showToast('حدث خطأ أثناء الاتصال بالمدوّن الذكي.');
} finally {
setScribeLoading(false);
}
};
// Backup Export & Restore
const handleExportFullBackup = () => {
const payload = {
exportedAt: new Date().toISOString(),
settings,
patients,
visits,
queueItems,
expenses,
};
const blob = new Blob([JSON.stringify(payload, null, 2)], {
type: 'application/json',
});
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = ⁠LOGOS-Clinic-Backup-${new Date().toISOString().slice(0, 10)}.json⁠;
a.click();
URL.revokeObjectURL(url);
};
const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
const file = e.target.files?.[0];
if (!file) return;
const reader = new FileReader();
reader.onload = () => {
try {
const parsed = JSON.parse(String(reader.result));
if (parsed.settings) updateSettings(parsed.settings);
if (Array.isArray(parsed.patients)) persistPatients(parsed.patients);
if (Array.isArray(parsed.visits)) persistVisits(parsed.visits);
if (Array.isArray(parsed.queueItems)) persistQueue(parsed.queueItems);
if (Array.isArray(parsed.expenses)) persistExpenses(parsed.expenses);
showToast('تمت استعادة النسخة الاحتياطية بنجاح ✓');
} catch {
showToast('ملف النسخة الاحتياطية غير صالح.');
}
};
reader.readAsText(file);
};
const filteredPatients = useMemo(() => {
const q = patientSearch.trim().toLowerCase();
if (!q) return patients;
return patients.filter((p) =>
⁠${p.fullName} ${p.fileNumber} ${p.phone}⁠.toLowerCase().includes(q)
);
}, [patients, patientSearch]);
if (!mounted) {
return (
<div className="flex min-h-screen items-center justify-center bg-clinic-canvas p-6">
<div className="flex items-center gap-3 rounded-2xl border border-clinic-border bg-clinic-card px-6 py-4 shadow-clinical">
<div className="h-5 w-5 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
<span className="text-sm font-bold text-clinic-ink">
جاري تشغيل منصة LOGOS الطبية...
</span>
</div>
</div>
);
}
const waitingCount = queueItems.filter((q) => q.status === 'waiting').length;
return (
<div className="flex min-h-screen bg-clinic-canvas text-clinic-ink">
{/* ====================================================================
1. COLLAPSIBLE SIDEBAR (Contains Doctor View, Reception Queue,
Patients Archive, Finance & Payroll, Print Studio, Settings & Owner)
==================================================================== /}
<aside
data-sidebar
className={⁠no-print sticky top-0 z-30 flex h-screen shrink-0 flex-col border-l border-clinic-border bg-clinic-card transition-all duration-200 ${ sidebarOpen ? 'w-64' : 'w-[72px]' }⁠}
>
{/ Brand Header */}
<div className="flex items-center justify-between border-b border-clinic-border px-3.5 py-4">
{sidebarOpen && (
<div className="min-w-0">
<div className="flex items-center gap-2">
<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600 font-black text-white shadow-sm">
L
</span>
<div className="min-w-0">
<div className="truncate text-sm font-extrabold text-clinic-ink">
LOGOS Clinic
</div>
<div className="truncate text-[10px] font-semibold text-teal-600 dark:text-teal-300">
{currentSpecialty.nameAr}
</div>
</div>
</div>
</div>
)}
<button
type="button"
onClick={() => setSidebarOpen((prev) => !prev)}
className="mx-auto rounded-xl border border-clinic-border bg-clinic-subtle p-2 text-clinic-secondary transition hover:text-clinic-ink"
title={sidebarOpen ? 'طي القائمة الجانبية' : 'توسيع القائمة الجانبية'}
>
{sidebarOpen ? (
<PanelRightClose className="h-4 w-4" />
) : (
<PanelRightOpen className="h-4 w-4" />
)}
</button>
</div>
{/* Role Switcher Pill (Doctor vs Reception) */}
{sidebarOpen && (
<div className="border-b border-clinic-border px-3 py-2.5">
<div className="grid grid-cols-2 gap-1 rounded-xl bg-clinic-subtle p-1 text-[11px] font-bold">
<button
type="button"
onClick={() => {
setStaffRole('doctor');
setActiveSection('consultation');
}}
className={⁠rounded-lg py-1.5 transition ${ staffRole === 'doctor' ? 'bg-teal-600 text-white shadow-sm' : 'text-clinic-secondary hover:text-clinic-ink' }⁠}
>
وضع الطبيب
</button>
<button
type="button"
onClick={() => {
setStaffRole('reception');
setActiveSection('queue');
}}
className={⁠rounded-lg py-1.5 transition ${ staffRole === 'reception' ? 'bg-teal-600 text-white shadow-sm' : 'text-clinic-secondary hover:text-clinic-ink' }⁠}
>
وضع السكرتير
</button>
</div>
</div>
)}
{/* Sidebar Navigation Items */}
<nav className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-3">
{[
{
id: 'consultation' as SidebarSection,
label: 'واجهة الطبيب والفحص',
icon: Stethoscope,
hiddenForReception: true,
},
{
id: 'queue' as SidebarSection,
label: 'السكرتير والطابور الذكي',
icon: CalendarClock,
badge: waitingCount > 0 ? waitingCount : undefined,
},
{
id: 'patients' as SidebarSection,
label: 'سجلات المرضى (EMR)',
icon: Users,
badge: patients.length,
},
{
id: 'finance' as SidebarSection,
label: 'السجل المالي والرواتب',
icon: Wallet,
},
{
id: 'print_studio' as SidebarSection,
label: 'استوديو الطباعة A4 / A5',
icon: Printer,
},
{
id: 'settings' as SidebarSection,
label: 'الإعدادات والاختصاصات',
icon: Settings,
},
]
.filter((item) => !(staffRole === 'reception' && item.hiddenForReception))
.map((item) => {
const Icon = item.icon;
const isActive = activeSection === item.id;
return (
<button
key={item.id}
type="button"
onClick={() => setActiveSection(item.id)}
title={item.label}
className={⁠flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${ isActive ? 'bg-teal-600 text-white shadow-sm' : 'text-clinic-secondary hover:bg-clinic-subtle hover:text-clinic-ink' }⁠}
>
<div className="flex items-center gap-2.5 truncate">
<Icon className="h-4 w-4 shrink-0" />
{sidebarOpen && <span className="truncate">{item.label}</span>}
</div>
{sidebarOpen && item.badge !== undefined && (
<span
className={⁠rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ isActive ? 'bg-white/20 text-white' : 'bg-clinic-subtle text-clinic-ink' }⁠}
>
{item.badge}
</span>
)}
</button>
);
})}
</nav>
{/* Sidebar Footer: Theme, Language & Super Admin Owner */}
<div className="space-y-2 border-t border-clinic-border p-2.5">
<div className="flex items-center justify-center gap-1.5">
<button
type="button"
onClick={() =>
updateSettings({
themeMode: settings.themeMode === 'dark' ? 'light' : 'dark',
})
}
className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600/40"
title="تبديل الوضع الليلي / النهاري"
>
{settings.themeMode === 'dark' ? (
<Sun className="h-3.5 w-3.5 text-amber-400" />
) : (
<Moon className="h-3.5 w-3.5 text-slate-600" />
)}
{sidebarOpen && (
<span>{settings.themeMode === 'dark' ? 'نهاري' : 'ليلي'}</span>
)}
</button>
<button
type="button"
onClick={() =>
updateSettings({
language: settings.language === 'en' ? 'ar' : 'en',
})
}
className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600/40"
title="تبديل اللغة"
>
<Globe className="h-3.5 w-3.5 text-teal-600" />
{sidebarOpen && (
<span>{settings.language === 'en' ? 'عربي' : 'EN'}</span>
)}
</button>
</div>
<button
type="button"
onClick={() => setOwnerModalOpen(true)}
className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-600/30 bg-teal-600/10 px-3 py-2 text-xs font-bold text-teal-700 transition hover:bg-teal-600/20 dark:text-teal-300"
title="غرفة تحكم المالك والتراخيص"
>
<ShieldCheck className="h-4 w-4 shrink-0" />
{sidebarOpen && <span>غرفة تحكم المالك</span>}
</button>
</div>
</aside>
{/* ====================================================================
2. MAIN WORKSPACE AREA
==================================================================== /}
<div className="flex min-w-0 flex-1 flex-col">
{/ Top Clinical Context Bar */}
<header className="no-print sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-clinic-border bg-clinic-card/95 px-4 py-3 backdrop-blur-md sm:px-6">
<div className="flex flex-wrap items-center gap-3">
<div>
<div className="flex items-center gap-2">
<h1 className="text-sm font-extrabold text-clinic-ink sm:text-base">
{settings.clinicName}
</h1>
<span className="rounded-lg bg-teal-600/15 px-2.5 py-0.5 text-[11px] font-bold text-teal-700 dark:text-teal-300">
{currentSpecialty.nameAr}
</span>
</div>
<p className="text-[11px] text-clinic-secondary">
{settings.doctorName} • {settings.doctorTitle}
</p>
</div>
</div>
{/* Quick Specialty Switcher & Active Patient Selector */}
<div className="flex flex-wrap items-center gap-2">
<select
value={settings.specialtyId}
onChange={(e) =>
updateSettings({
specialtyId: normalizeSpecialtyId(e.target.value),
})
}
aria-label="تبديل الاختصاص الطبي"
className="logos-input max-w-[200px]"
>
{SPECIALTIES.map((sp) => (
<option key={sp.id} value={sp.id}>
{sp.nameAr}
</option>
))}
</select>
{activeSection === 'consultation' && (
<>
<button
type="button"
onClick={() => setScribeOpen((prev) => !prev)}
className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-500/20 dark:text-indigo-300"
>
<Mic className="h-3.5 w-3.5" />
<span>المدوّن الصوتي AI</span>
</button>
<button
type="button"
onClick={() => {
setPrintMode('prescription_only');
setPaperSize('A5');
setActiveSection('print_studio');
}}
className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600/40"
>
<Printer className="h-3.5 w-3.5 text-teal-600" />
<span>طباعة الوصفة</span>
</button>
<button
type="button"
onClick={handleSaveVisit}
className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
>
<Save className="h-3.5 w-3.5" />
<span>حفظ الزيارة</span>
</button>
</>
)}
</div>
</header>
{/* Toast Banner */}
{toastMsg && (
<div className="no-print fixed bottom-5 left-5 z-50 flex items-center gap-2 rounded-2xl border border-teal-500/40 bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-clinical-lg">
<CheckCircle2 className="h-4 w-4 text-teal-400" />
<span>{toastMsg}</span>
</div>
)}
{/* Main Content Router /}
<main className="mx-auto w-full max-w-[1520px] flex-1 p-4 sm:p-6">
{/ ================================================================
SECTION A: FOCUSED DOCTOR CONSULTATION WORKSPACE (5 CORE ICONS)
================================================================ /}
{activeSection === 'consultation' && (
<div className="space-y-4">
{/ Active Patient Ribbon */}
<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-3.5 shadow-clinical">
<div className="flex flex-wrap items-center gap-3">
<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/15 font-extrabold text-teal-700 dark:text-teal-300">
{activePatient?.fullName?.slice(0, 1) || 'م'}
</div>
<div>
<div className="flex flex-wrap items-center gap-2">
<select
value={activePatient?.id || ''}
onChange={(e) => {
const found = patients.find((p) => p.id === e.target.value);
if (found) {
setActivePatientId(found.id);
resetConsultationEditor(found);
}
}}
className="rounded-lg border border-clinic-border bg-clinic-subtle px-2.5 py-1 text-sm font-extrabold text-clinic-ink outline-none"
>
{patients.map((p) => (
<option key={p.id} value={p.id}>
{p.fullName} ({p.fileNumber})
</option>
))}
</select>
{activePatient && (
<span className="text-xs text-clinic-secondary">
{activePatient.age} سنة •{' '}
{activePatient.gender === 'male' ? 'ذكر' : 'أنثى'} •{' '}
{activePatient.phone}
</span>
)}
</div>
{activePatient && (
<div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
{activePatient.allergies?.length > 0 && (
<span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-bold text-rose-600">
حساسية: {activePatient.allergies.join('، ')}
</span>
)}
{activePatient.isPregnant && (
<span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-300">
حامل
</span>
)}
{activePatient.chronicDiseases?.map((cd, i) => (
<span
key={i}
className="rounded-md bg-clinic-subtle px-2 py-0.5 font-semibold text-clinic-secondary"
>
{cd}
</span>
))}
</div>
)}
</div>
</div>
{/* Next Waiting Patient Quick Switch */}
<div className="flex items-center gap-2 text-xs">
<span className="text-clinic-secondary">
المنتظرون بالصالة: <strong>{waitingCount}</strong>
</span>
<button
type="button"
onClick={() => setActiveSection('queue')}
className="inline-flex items-center gap-1 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-1.5 font-bold text-clinic-ink transition hover:border-teal-600/40"
>
<span>طابور السكرتير</span>
<ArrowUpRight className="h-3.5 w-3.5 text-teal-600" />
</button>
</div>
</div>
{/* Collapsible AI Voice Scribe Drawer */}
{scribeOpen && (
<div className="animate-fade-slide-up rounded-2xl border border-indigo-500/35 bg-clinic-card p-4 shadow-clinical">
<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
<div className="flex items-center gap-2 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
<Sparkles className="h-4 w-4" />
<span>
المدوّن الصوتي السريري الذكي — يفرّغ القصة والفحص والوصفة بضغطة واحدة
</span>
</div>
<button
type="button"
onClick={toggleBrowserSpeechRecognition}
className={⁠inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white transition ${ isRecordingVoice ? 'animate-pulse bg-rose-600' : 'bg-indigo-600 hover:bg-indigo-700' }⁠}
>
<Mic className="h-3.5 w-3.5" />
<span>
{isRecordingVoice ? 'إيقاف التسجيل الصوتي' : 'بدء التحدث بالميكروفون'}
</span>
</button>
</div>
<textarea
rows={3}
value={scribeTranscript}
onChange={(e) => setScribeTranscript(e.target.value)}
placeholder="تحدث أو اكتب ملاحظات الزيارة بحرية (عربي / إنجليزي) وسيقوم النظام بتنظيمها في الحقول الطبية والوصفة..."
className="w-full rounded-xl border border-clinic-border bg-clinic-subtle p-3 text-sm text-clinic-ink outline-none focus:border-indigo-500"
/>
<div className="mt-2.5 flex justify-end gap-2">
<button
type="button"
onClick={() => setScribeOpen(false)}
className="rounded-xl border border-clinic-border px-3 py-1.5 text-xs font-bold text-clinic-secondary"
>
إغلاق
</button>
<button
type="button"
disabled={scribeLoading || !scribeTranscript.trim()}
onClick={handleRunAiScribe}
className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:opacity-50"
>
<Sparkles className="h-3.5 w-3.5" />
<span>
{scribeLoading ? 'جاري التحليل والتنظيم...' : 'توزيع ذكي في السجل والوصفة'}
</span>
</button>
</div>
</div>
)}
{/* 5 CORE DOCTOR ICONS BAR (Clean, Distraction-Free Clinical Focus) */}
<div className="grid grid-cols-2 gap-2 rounded-2xl border border-clinic-border bg-clinic-card p-2 shadow-clinical sm:grid-cols-5">
{[
{
id: 'hx' as DoctorCoreTab,
code: 'Hx',
title: 'التاريخ المرضي والشكوى',
icon: ClipboardList,
badge: chiefComplaint ? '✓' : undefined,
},
{
id: 'ex' as DoctorCoreTab,
code: 'Ex',
title: 'الفحص السريري والعلامات',
icon: Activity,
badge: examinationFindings || vitalSigns.bp ? '✓' : undefined,
},
{
id: 'procedures' as DoctorCoreTab,
code: 'Procedures',
title: 'الإجراءات التخصصية',
icon: Wand2,
badge: procedures.length > 0 ? procedures.length : undefined,
},
{
id: 'rx_plan' as DoctorCoreTab,
code: 'Rx & Plan',
title: 'التشخيص والوصفة والفحوصات',
icon: Pill,
badge:
prescriptions.length + diagnostics.length > 0
? prescriptions.length + diagnostics.length
: undefined,
},
{
id: 'anatomy_3d' as DoctorCoreTab,
code: '3D Anatomy',
title: 'التشريح ثلاثي الأبعاد',
icon: Box,
badge:
anatomyPins.length + anatomySnapshots.length > 0
? anatomyPins.length + anatomySnapshots.length
: undefined,
},
].map((tab) => {
const Icon = tab.icon;
const active = doctorTab === tab.id;
return (
<button
key={tab.id}
type="button"
onClick={() => setDoctorTab(tab.id)}
className={⁠flex items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-right transition ${ active ? 'bg-teal-600 text-white shadow-sm' : 'bg-clinic-subtle/60 text-clinic-ink hover:bg-clinic-subtle' }⁠}
>
<div className="flex items-center gap-2.5 min-w-0">
<div
className={⁠flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ active ? 'bg-white/20 text-white' : 'bg-teal-600/15 text-teal-700 dark:text-teal-300' }⁠}
>
<Icon className="h-5 w-5" />
</div>
<div className="min-w-0">
<div className="font-mono text-[11px] font-extrabold opacity-85">
{tab.code}
</div>
<div className="truncate text-xs font-extrabold">
{tab.title}
</div>
</div>
</div>
{tab.badge !== undefined && (
<span
className={⁠rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ active ? 'bg-white/25 text-white' : 'bg-teal-600/15 text-teal-700 dark:text-teal-300' }⁠}
>
{tab.badge}
</span>
)}
</button>
);
})}
</div>
{/* Doctor Workspace Split: Left/Main Clinical Tab + Right Cute Interactive AI Copilot /}
<div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
{/ Main Active Clinical Tab (8 Columns) /}
<div className="space-y-4 xl:col-span-8">
{/ TAB 1: Hx (Chief Complaint & History of Present Illness) */}
{doctorTab === 'hx' && (
<div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<div className="flex items-center justify-between border-b border-clinic-border pb-3">
<h2 className="text-sm font-extrabold text-clinic-ink">
1. التاريخ المرضي والشكوى الرئيسية (Chief Complaint & HPI)
</h2>
<span className="text-[11px] text-clinic-secondary">
إكمال تلقائي ذكي حسب اختصاص {currentSpecialty.nameAr}
</span>
</div>
<SmartAutocompleteInput
label="الشكوى الرئيسية (Chief Complaint)"
specialtyId={settings.specialtyId}
field="chiefComplaint"
value={chiefComplaint}
onChange={setChiefComplaint}
placeholder="اكتب الشكوى الرئيسية أو اختر من القائمة المنسدلة..."
/>
<SmartAutocompleteInput
label="تفاصيل القصة المرضية (History of Present Illness - HPI)"
specialtyId={settings.specialtyId}
field="historyOfPresentIllness"
value={historyOfPresentIllness}
onChange={setHistoryOfPresentIllness}
multiline
rows={5}
appendMode
placeholder="اكتب تفاصيل بداية الأعراض، مدتها، العوامل المحفزة والمخففة..."
/>
<div className="flex justify-end pt-2">
<button
type="button"
onClick={() => setDoctorTab('ex')}
className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
>
<span>التالي: الفحص السريري (Ex)</span>
</button>
</div>
</div>
)}
{/* TAB 2: Ex (Vital Signs & Physical Examination) */}
{doctorTab === 'ex' && (
<div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-3">
<h2 className="text-sm font-extrabold text-clinic-ink">
2. العلامات الحيوية والفحص السريري (Vitals & Physical Exam)
</h2>
{calculatedBmi && (
<span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-300">
BMI: {calculatedBmi} kg/m²
</span>
)}
</div>
{/* Vital Signs Grid */}
<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
<div>
<label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
ضغط الدم (BP mmHg)
</label>
<input
type="text"
value={vitalSigns.bp}
onChange={(e) =>
setVitalSigns({ ...vitalSigns, bp: e.target.value })
}
placeholder="120/80"
dir="ltr"
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
النبض (HR bpm)
</label>
<input
type="text"
value={vitalSigns.hr}
onChange={(e) =>
setVitalSigns({ ...vitalSigns, hr: e.target.value })
}
placeholder="78"
dir="ltr"
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
الحرارة (Temp °C)
</label>
<input
type="text"
value={vitalSigns.temp}
onChange={(e) =>
setVitalSigns({ ...vitalSigns, temp: e.target.value })
}
placeholder="37.0"
dir="ltr"
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
الأكسجة (SpO₂ %)
</label>
<input
type="text"
value={vitalSigns.spo2}
onChange={(e) =>
setVitalSigns({ ...vitalSigns, spo2: e.target.value })
}
placeholder="98"
dir="ltr"
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
سكر الدم (RBS mg/dL)
</label>
<input
type="text"
value={vitalSigns.rbs}
onChange={(e) =>
setVitalSigns({ ...vitalSigns, rbs: e.target.value })
}
placeholder="105"
dir="ltr"
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
معدل التنفس (RR /min)
</label>
<input
type="text"
value={vitalSigns.rr}
onChange={(e) =>
setVitalSigns({ ...vitalSigns, rr: e.target.value })
}
placeholder="16"
dir="ltr"
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
الوزن (Weight kg)
</label>
<input
type="text"
value={vitalSigns.weight}
onChange={(e) =>
setVitalSigns({ ...vitalSigns, weight: e.target.value })
}
placeholder="75"
dir="ltr"
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-[11px] font-bold text-clinic-secondary">
الطول (Height cm)
</label>
<input
type="text"
value={vitalSigns.height}
onChange={(e) =>
setVitalSigns({ ...vitalSigns, height: e.target.value })
}
placeholder="175"
dir="ltr"
className="logos-input w-full"
/>
</div>
</div>
<SmartAutocompleteInput
label="نتائج الفحص السريري (Physical Examination Findings)"
specialtyId={settings.specialtyId}
field="examinationFindings"
value={examinationFindings}
onChange={setExaminationFindings}
multiline
rows={5}
appendMode
placeholder="اكتب موجودات الفحص السريري أو أدرج قالب الفحص الجاهز..."
/>
<div className="flex justify-between pt-2">
<button
type="button"
onClick={() => setDoctorTab('hx')}
className="rounded-xl border border-clinic-border px-4 py-2 text-xs font-bold text-clinic-secondary"
>
السابق: التاريخ المرضي
</button>
<button
type="button"
onClick={() => setDoctorTab('procedures')}
className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
>
التالي: الإجراءات التخصصية
</button>
</div>
</div>
)}
{/* TAB 3: Special Procedures (Tailored to Active Specialty + Billing) */}
{doctorTab === 'procedures' && (
<div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-3">
<div>
<h2 className="text-sm font-extrabold text-clinic-ink">
3. الإجراءات التخصصية والجلسات ({currentSpecialty.nameAr})
</h2>
<p className="text-[11px] text-clinic-secondary">
تُضاف رسوم الإجراءات تلقائياً إلى فاتورة الزيارة والسجل المالي
</p>
</div>
<span className="rounded-xl bg-emerald-500/15 px-3 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
إجمالي الفاتورة: {totalVisitBill.toLocaleString()} {settings.currency}
</span>
</div>
{/* One-Click Specialty Procedure Cards */}
<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
{currentSpecialty.specialProcedures.map((spProc) => (
<button
key={spProc.id}
type="button"
onClick={() =>
handleAddProcedure({
name: spProc.name,
nameEn: spProc.nameEn,
category: spProc.category,
deviceOrMaterial: spProc.deviceOrMaterial,
targetArea: spProc.targetArea,
fee: spProc.defaultFee || 0,
})
}
className="flex items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/60 p-3 text-right transition hover:border-teal-600/50 hover:bg-teal-600/5"
>
<div className="min-w-0">
<div className="truncate text-xs font-extrabold text-clinic-ink">
{spProc.name}
</div>
<div className="truncate text-[11px] text-clinic-secondary">
{spProc.nameEn}
</div>
</div>
<div className="shrink-0 text-left">
<span className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white">
<Plus className="h-3 w-3" />
<span>
{spProc.defaultFee
? spProc.defaultFee.toLocaleString()
: 'إضافة'}
</span>
</span>
</div>
</button>
))}
</div>
{/* Recorded Visit Procedures Table */}
{procedures.length > 0 && (
<div className="space-y-2 rounded-xl border border-clinic-border bg-clinic-subtle/40 p-3">
<div className="text-xs font-extrabold text-clinic-ink">
الإجراءات المنفّذة في هذه الزيارة ({procedures.length})
</div>
{procedures.map((proc) => (
<div
key={proc.id}
className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-card p-2.5 text-xs"
>
<div className="min-w-0 flex-1">
<div className="font-bold text-clinic-ink">
{proc.name}
</div>
<input
type="text"
value={proc.notes || ''}
onChange={(e) =>
setProcedures((prev) =>
prev.map((item) =>
item.id === proc.id
? { ...item, notes: e.target.value }
: item
)
)
}
placeholder="ملاحظات الإجراء / الجرعة / المنطقة..."
className="mt-1 w-full rounded-lg border border-clinic-border bg-clinic-subtle px-2.5 py-1 text-[11px]"
/>
</div>
<div className="flex items-center gap-2">
<input
type="number"
value={proc.fee || 0}
onChange={(e) =>
setProcedures((prev) =>
prev.map((item) =>
item.id === proc.id
? { ...item, fee: Number(e.target.value) || 0 }
: item
)
)
}
className="logos-input w-28 text-left font-bold"
/>
<button
type="button"
onClick={() =>
setProcedures((prev) =>
prev.filter((item) => item.id !== proc.id)
)
}
className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-500/10"
>
<Trash2 className="h-4 w-4" />
</button>
</div>
</div>
))}
</div>
)}
</div>
)}
{/* TAB 4: Rx & Plan (Diagnosis, Prescriptions, Labs/Radiology, Advice) */}
{doctorTab === 'rx_plan' && (
<div className="space-y-5 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-3">
<h2 className="text-sm font-extrabold text-clinic-ink">
4. التشخيص والوصفة الطبية والفحوصات (Diagnosis, Rx & Orders)
</h2>
<button
type="button"
onClick={() => {
setPrintMode('prescription_only');
setPaperSize('A5');
setActiveSection('print_studio');
}}
className="inline-flex items-center gap-1 rounded-xl bg-teal-600/15 px-3 py-1.5 text-xs font-bold text-teal-700 hover:bg-teal-600/25 dark:text-teal-300"
>
<Printer className="h-3.5 w-3.5" />
<span>معاينة وطباعة الوصفة</span>
</button>
</div>
{/* Diagnosis with ICD-10 Autocomplete */}
<SmartAutocompleteInput
label="التشخيص النهائي / المبدئي (Diagnosis & ICD-10)"
specialtyId={settings.specialtyId}
field="diagnosis"
value={diagnosis}
onChange={setDiagnosis}
placeholder="ابحث عن التشخيص أو رمز ICD-10..."
/>
{/* Prescription Builder */}
<div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-subtle/40 p-4">
<div className="text-xs font-extrabold text-clinic-ink">
الوصفة الدوائية (Electronic Prescription — Rx)
</div>
<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
<div className="sm:col-span-5">
<SmartAutocompleteInput
specialtyId={settings.specialtyId}
field="medications"
value={rxDrug}
onChange={setRxDrug}
onSelectItem={(item) => {
setRxDrug(item.value);
const parts = (item.defaultDoseOrDetail || '').split('•');
if (parts[0]) setRxDosage(parts[0].trim());
if (parts[1]) setRxFreq(parts[1].trim());
if (parts[2]) setRxDuration(parts[2].trim());
if (item.labelAr) setRxInstructions(item.labelAr);
}}
showQuickChips={false}
placeholder="اسم الدواء والتركيز..."
/>
</div>
<div className="sm:col-span-2">
<input
type="text"
value={rxDosage}
onChange={(e) => setRxDosage(e.target.value)}
placeholder="الجرعة (500 mg)"
className="logos-input w-full"
/>
</div>
<div className="sm:col-span-3">
<input
type="text"
value={rxFreq}
onChange={(e) => setRxFreq(e.target.value)}
placeholder="التكرار (BID / TID)"
className="logos-input w-full"
/>
</div>
<div className="sm:col-span-2">
<input
type="text"
value={rxDuration}
onChange={(e) => setRxDuration(e.target.value)}
placeholder="المدة (7 days)"
className="logos-input w-full"
/>
</div>
</div>
<div className="flex flex-wrap gap-2">
<input
type="text"
value={rxInstructions}
onChange={(e) => setRxInstructions(e.target.value)}
placeholder="تعليمات الاستخدام للمريض (مثلاً: بعد الطعام مباشرة)..."
className="logos-input flex-1"
/>
<button
type="button"
onClick={() => {
if (!rxDrug.trim()) return;
handleAddMedication({
drugName: rxDrug.trim(),
dosage: rxDosage.trim() || '1 dose',
frequency: rxFreq.trim() || 'BID',
duration: rxDuration.trim() || '7 days',
instructions: rxInstructions.trim() || undefined,
route: 'oral',
});
setRxDrug('');
setRxDosage('');
setRxInstructions('');
}}
className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
>
<Plus className="h-4 w-4" />
<span>إضافة للوصفة</span>
</button>
</div>
{/* Prescribed Medications List */}
{prescriptions.length > 0 && (
<div className="space-y-2 pt-2">
{prescriptions.map((med, idx) => (
<div
key={med.id}
className="flex items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-card px-3.5 py-2.5 text-xs"
>
<div className="min-w-0">
<div className="font-extrabold text-clinic-ink">
{idx + 1}. {med.drugName}{' '}
<span className="font-mono text-teal-600">
({med.dosage})
</span>
</div>
<div className="text-[11px] text-clinic-secondary">
{med.frequency} • {med.duration}
{med.instructions ? ⁠ — ${med.instructions}⁠ : ''}
</div>
</div>
<button
type="button"
onClick={() =>
setPrescriptions((prev) =>
prev.filter((p) => p.id !== med.id)
)
}
className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-500/10"
>
<Trash2 className="h-4 w-4" />
</button>
</div>
))}
</div>
)}
</div>
{/* Diagnostic Orders (Labs & Radiology) */}
<div className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-subtle/40 p-4">
<div className="text-xs font-extrabold text-clinic-ink">
طلبات المختبر والأشعة والفحص النسيجي (Diagnostics)
</div>
<div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
<select
value={diagType}
onChange={(e) =>
setDiagType(
e.target.value as 'lab' | 'radiology' | 'pathology'
)
}
className="logos-input sm:col-span-3"
>
<option value="lab">تحليل مختبري (Lab)</option>
<option value="radiology">أشعة / سونار / رنين</option>
<option value="pathology">فحص نسيجي (Biopsy)</option>
</select>
<div className="sm:col-span-5">
<SmartAutocompleteInput
specialtyId={settings.specialtyId}
field={diagType === 'lab' ? 'labs' : 'radiology'}
value={diagName}
onChange={setDiagName}
showQuickChips={false}
placeholder="اسم الفحص المطلوب..."
/>
</div>
<select
value={diagUrgency}
onChange={(e) =>
setDiagUrgency(e.target.value as 'routine' | 'urgent')
}
className="logos-input sm:col-span-2"
>
<option value="routine">اعتيادي</option>
<option value="urgent">عاجل (Urgent)</option>
</select>
<button
type="button"
onClick={() => {
if (!diagName.trim()) return;
handleAddDiagnostic({
type: diagType,
name: diagName.trim(),
urgency: diagUrgency,
});
setDiagName('');
}}
className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-700 sm:col-span-2"
>
+ طلب
</button>
</div>
{diagnostics.length > 0 && (
<div className="flex flex-wrap gap-2 pt-1">
{diagnostics.map((d) => (
<span
key={d.id}
className="inline-flex items-center gap-2 rounded-xl border border-clinic-border bg-clinic-card px-3 py-1.5 text-xs font-bold text-clinic-ink"
>
<span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] uppercase text-indigo-600 dark:text-indigo-300">
{d.type}
</span>
<span>{d.name}</span>
<button
type="button"
onClick={() =>
setDiagnostics((prev) =>
prev.filter((item) => item.id !== d.id)
)
}
className="text-rose-600 hover:opacity-75"
>
×
</button>
</span>
))}
</div>
)}
</div>
{/* Clinical Advice & Follow-up */}
<SmartAutocompleteInput
label="التوصيات والإرشادات للمريض (Clinical Advice)"
specialtyId={settings.specialtyId}
field="clinicalAdvice"
value={clinicalAdvice}
onChange={setClinicalAdvice}
multiline
rows={3}
appendMode
placeholder="اكتب تعليمات الحمية والمتابعة وعلامات الخطر..."
/>
</div>
)}
{/* TAB 5: 3D Anatomy Studio (All Specialties including Internal Medicine) */}
{doctorTab === 'anatomy_3d' && (
<InteractiveAnatomyStudio
specialtyId={settings.specialtyId}
pins={anatomyPins}
onChangePins={setAnatomyPins}
dentalChart={dentalChart}
onChangeDentalChart={setDentalChart}
snapshots={anatomySnapshots}
onCaptureSnapshot={(snap) => {
setAnatomySnapshots((prev) => [...prev, snap]);
showToast('تم التقاط الصورة التشريحية وإرفاقها بالتقرير ✓');
}}
onDeleteSnapshot={(id) =>
setAnatomySnapshots((prev) => prev.filter((s) => s.id !== id))
}
patientName={activePatient?.fullName}
/>
)}
</div>
{/* Right Docked Cute Interactive AI Copilot (4 Columns) */}
<div className="xl:col-span-4">
<div className="sticky top-20">
<DynamicClinicalCopilot
specialtyId={settings.specialtyId}
patient={activePatient}
chiefComplaint={chiefComplaint}
historyOfPresentIllness={historyOfPresentIllness}
examinationFindings={examinationFindings}
diagnosis={diagnosis}
vitalSigns={vitalSigns}
prescriptions={prescriptions}
diagnostics={diagnostics}
onApplyDiagnosis={(dx) => {
setDiagnosis(dx);
showToast(⁠تم اعتماد التشخيص: ${dx}⁠);
}}
onAddDiagnostic={(ord) => {
handleAddDiagnostic(ord);
showToast(⁠تمت إضافة الفحص: ${ord.name}⁠);
}}
onAddMedication={(med) => {
handleAddMedication(med);
showToast(⁠تمت إضافة الدواء للوصفة: ${med.drugName}⁠);
}}
onReplaceMedication={handleReplaceMedication}
onRemoveMedication={handleRemoveMedication}
/>
</div>
</div>
</div>
</div>
)}
{/* ================================================================
SECTION B: RECEPTION & SMART QUEUE MANAGEMENT (INSIDE SIDEBAR)
================================================================ /}
{activeSection === 'queue' && (
<div className="space-y-5">
{/ Quick Patient Registration & Ticket Booking Card */}
<form
onSubmit={handleRegisterQueuePatient}
className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical"
>
<div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-clinic-ink">
<UserPlus className="h-4 w-4 text-teal-600" />
<span>مكتب السكرتير والاستقبال — تسجيل مريض جديد وحجز دور</span>
</div>
<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
<input
type="text"
required
value={qPatientName}
onChange={(e) => setQPatientName(e.target.value)}
placeholder="اسم المريض الثلاثي"
className="logos-input lg:col-span-2"
/>
<input
type="text"
value={qPatientPhone}
onChange={(e) => setQPatientPhone(e.target.value)}
placeholder="رقم الهاتف / واتساب"
className="logos-input"
/>
<input
type="number"
min={0}
max={120}
value={qPatientAge}
onChange={(e) => setQPatientAge(e.target.value)}
placeholder="العمر"
className="logos-input"
/>
<select
value={qPatientGender}
onChange={(e) =>
setQPatientGender(e.target.value as 'male' | 'female')
}
className="logos-input"
>
<option value="male">ذكر</option>
<option value="female">أنثى</option>
</select>
<select
value={qVisitType}
onChange={(e) =>
setQVisitType(e.target.value as 'new' | 'follow-up')
}
className="logos-input"
>
<option value="new">كشفية جديدة</option>
<option value="follow-up">مراجعة (Follow-up)</option>
</select>
</div>
<div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
<input
type="text"
value={qAllergies}
onChange={(e) => setQAllergies(e.target.value)}
placeholder="حساسية دوائية (مثال: Penicillin, NSAID)"
className="logos-input sm:col-span-2"
/>
<input
type="number"
value={qEgfr}
onChange={(e) => setQEgfr(e.target.value)}
placeholder="eGFR الكلوي (اختياري)"
className="logos-input"
/>
<div className="flex items-center justify-between gap-2">
{qPatientGender === 'female' && (
<label className="inline-flex items-center gap-1.5 text-xs font-bold text-clinic-ink">
<input
type="checkbox"
checked={qIsPregnant}
onChange={(e) => setQIsPregnant(e.target.checked)}
className="h-4 w-4 accent-teal-600"
/>
<span>حامل</span>
</label>
)}
<button
type="submit"
className="mr-auto rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
>
حجز تذكرة بالطابور
</button>
</div>
</div>
</form>
{/* Active Queue List */}
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<h2 className="mb-4 text-sm font-extrabold text-clinic-ink">
طابور الانتظار اليومي ({queueItems.length})
</h2>
<div className="space-y-2.5">
{queueItems.map((ticket) => (
<div
key={ticket.id}
className={⁠flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${ ticket.status === 'in-progress' ? 'border-teal-600 bg-teal-600/10' : 'border-clinic-border bg-clinic-subtle/50' }⁠}
>
<div className="flex items-center gap-3">
<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 font-mono text-sm font-black text-white">
#{ticket.ticketNumber}
</span>
<div>
<div className="flex items-center gap-2">
<span className="text-sm font-extrabold text-clinic-ink">
{ticket.patientName}
</span>
<span
className={⁠rounded-full px-2.5 py-0.5 text-[10px] font-bold ${ ticket.status === 'in-progress' ? 'bg-teal-600 text-white' : ticket.status === 'completed' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300' }⁠}
>
{ticket.status === 'in-progress'
? 'داخل غرفة الطبيب'
: ticket.status === 'completed'
? 'مكتمل'
: 'بانتظار الدخول'}
</span>
</div>
<div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-clinic-secondary">
<span className="inline-flex items-center gap-1">
<Phone className="h-3 w-3" />
{ticket.patientPhone || '-'}
</span>
<span className="inline-flex items-center gap-1">
<Clock className="h-3 w-3" />
{ticket.expectedTimeFormatted}
</span>
<span>
الرسوم:{' '}
<strong>
{(ticket.feeAmount || 0).toLocaleString()}{' '}
{settings.currency}
</strong>
</span>
</div>
</div>
</div>
<div className="flex items-center gap-2">
<button
type="button"
onClick={() => handleCallTicketToDoctor(ticket)}
className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
>
<UserCheck className="h-4 w-4" />
<span>إدخال للطبيب</span>
</button>
<button
type="button"
onClick={() =>
persistQueue(queueItems.filter((q) => q.id !== ticket.id))
}
className="rounded-xl border border-clinic-border p-2 text-rose-600 hover:bg-rose-500/10"
title="إلغاء التذكرة"
>
<Trash2 className="h-4 w-4" />
</button>
</div>
</div>
))}
</div>
</div>
</div>
)}
{/* ================================================================
SECTION C: PERMANENT EMR PATIENTS DIRECTORY
================================================================ */}
{activeSection === 'patients' && (
<div className="space-y-4">
<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<div>
<h2 className="text-base font-extrabold text-clinic-ink">
أرشيف وسجلات المرضى الدائمة ({patients.length})
</h2>
<p className="text-xs text-clinic-secondary">
الزيارات السريرية المحفوظة: {visits.length} زيارة
</p>
</div>
<div className="relative w-full sm:w-72">
<Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-clinic-muted" />
<input
type="text"
value={patientSearch}
onChange={(e) => setPatientSearch(e.target.value)}
placeholder="بحث بالاسم، رقم الملف، أو الهاتف..."
className="logos-input w-full pr-9"
/>
</div>
</div>
<div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
{filteredPatients.map((pat) => {
const patVisits = visits.filter((v) => v.patientId === pat.id);
return (
<div
key={pat.id}
className="flex flex-col justify-between rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical"
>
<div>
<div className="flex items-center justify-between">
<span className="rounded-lg bg-teal-600/15 px-2.5 py-0.5 font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
{pat.fileNumber}
</span>
<span className="text-[11px] text-clinic-secondary">
{patVisits.length} زيارات سابقة
</span>
</div>
<h3 className="mt-2 text-sm font-extrabold text-clinic-ink">
{pat.fullName}
</h3>
<p className="text-xs text-clinic-secondary">
{pat.age} سنة • {pat.gender === 'male' ? 'ذكر' : 'أنثى'} •{' '}
{pat.phone || '-'}
</p>
{pat.allergies?.length > 0 && (
<div className="mt-2 rounded-lg bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-600">
تحسس: {pat.allergies.join('، ')}
</div>
)}
</div>
<button
type="button"
onClick={() => {
setActivePatientId(pat.id);
resetConsultationEditor(pat);
setActiveSection('consultation');
setDoctorTab('hx');
}}
className="mt-4 w-full rounded-xl bg-teal-600 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
>
فتح زيارة سريرية جديدة للمريض
</button>
</div>
);
})}
</div>
</div>
)}
{/* ================================================================
SECTION D: CLINIC FINANCE, CHARTS & STAFF PAYROLL
================================================================ */}
{activeSection === 'finance' && (
<ClinicFinanceDashboard
visits={visits}
queueItems={queueItems}
expenses={expenses}
onAddExpense={(exp) => {
persistExpenses([
{ ...exp, id: ⁠exp-${Date.now()}⁠ },
...expenses,
]);
showToast('تم تسجيل القيد المالي بنجاح');
}}
onDeleteExpense={(id) =>
persistExpenses(expenses.filter((e) => e.id !== id))
}
currency={settings.currency}
defaultConsultationFee={settings.consultationFee}
/>
)}
{/* ================================================================
SECTION E: A4 / A5 CLINICAL PRINT STUDIO
================================================================ /}
{activeSection === 'print_studio' && (
<div className="space-y-4">
{/ Print Controls (Hidden on actual print) */}
<div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="flex flex-wrap items-center gap-2">
<select
value={printMode}
onChange={(e) =>
setPrintMode(e.target.value as PrintDocumentMode)
}
className="logos-input"
>
<option value="prescription_only">وصفة طبية فقط (Rx)</option>
<option value="full_report_with_rx">
تقرير طبي شامل + الوصفة
</option>
<option value="full_report_without_rx">
تقرير طبي سريري بدون وصفة
</option>
</select>
<div className="flex rounded-xl border border-clinic-border bg-clinic-subtle p-1 text-xs font-bold">
{(['A5', 'A4'] as PrintPaperSize[]).map((sz) => (
<button
key={sz}
type="button"
onClick={() => setPaperSize(sz)}
className={⁠rounded-lg px-3 py-1 transition ${ paperSize === sz ? 'bg-teal-600 text-white' : 'text-clinic-secondary' }⁠}
>
ورق {sz}
</button>
))}
</div>
</div>
<button
type="button"
onClick={() => window.print()}
className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
>
<Printer className="h-4 w-4" />
<span>طباعة المستند الآن ({paperSize})</span>
</button>
</div>
{/* Printable Sheet Preview (Forced crisp white in @media print) /}
<div
className={⁠print-sheet mx-auto flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-8 text-slate-900 shadow-clinical ${ paperSize === 'A5' ? 'print-a5 max-w-[148mm] min-h-[210mm]' : 'print-a4 max-w-[210mm] min-h-[297mm]' }⁠}
>
<div>
{/ Bilingual Clinic Letterhead */}
<div className="flex items-start justify-between border-b-2 border-teal-700 pb-4">
<div className="text-right">
<h2 className="text-lg font-black text-teal-800">
{settings.clinicName}
</h2>
<div className="text-sm font-bold text-slate-800">
{settings.doctorName}
</div>
<div className="text-xs text-slate-600">
{settings.doctorTitle} • {currentSpecialty.nameAr}
</div>
</div>
<div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white">
<HeartPulse className="h-7 w-7" />
</div>
<div className="text-left" dir="ltr">
<div className="text-sm font-black text-teal-800">
{settings.clinicNameEn || 'LOGOS Medical Clinic'}
</div>
<div className="text-xs font-bold text-slate-800">
{settings.doctorNameEn || settings.doctorName}
</div>
<div className="text-[11px] text-slate-600">
{currentSpecialty.nameEn}
</div>
</div>
</div>
{/* Patient Demographics Strip */}
<div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
<div>
<span className="text-slate-500">المريض: </span>
<strong>{activePatient?.fullName || 'مراجع العيادة'}</strong>
</div>
<div>
<span className="text-slate-500">العمر / الجنس: </span>
<strong>
{activePatient?.age || '-'} سنة /{' '}
{activePatient?.gender === 'female' ? 'أنثى' : 'ذكر'}
</strong>
</div>
<div className="text-left">
<span className="text-slate-500">رقم الملف: </span>
<strong className="font-mono">
{activePatient?.fileNumber || 'LG-001'}
</strong>
</div>
</div>
{/* Clinical Findings (If Full Report Selected) */}
{printMode !== 'prescription_only' && (
<div className="mt-4 space-y-2.5 text-xs">
{chiefComplaint && (
<div>
<strong className="text-teal-800">
الشكوى الرئيسية (Chief Complaint):{' '}
</strong>
<span>{chiefComplaint}</span>
</div>
)}
{examinationFindings && (
<div>
<strong className="text-teal-800">
الفحص السريري (Examination):{' '}
</strong>
<span>{examinationFindings}</span>
</div>
)}
{diagnosis && (
<div className="rounded-lg bg-teal-50 px-3 py-2">
<strong className="text-teal-900">
التشخيص (Diagnosis):{' '}
</strong>
<span className="font-bold">{diagnosis}</span>
</div>
)}
</div>
)}
{/* Prescription Rx Section */}
{printMode !== 'full_report_without_rx' && (
<div className="mt-5">
<div className="mb-2 flex items-center gap-2 border-b border-slate-200 pb-1">
<span className="font-serif text-2xl font-black italic text-teal-700">
℞
</span>
<span className="text-xs font-bold text-slate-600">
العلاج الموصوف / Prescribed Medications
</span>
</div>
{prescriptions.length === 0 ? (
<p className="py-4 text-xs text-slate-400">
لم يتم إدراج أدوية في الوصفة الحالية.
</p>
) : (
<div className="divide-y divide-slate-200">
{prescriptions.map((med, i) => (
<div
key={med.id}
className="flex items-start justify-between gap-2 py-2.5 text-xs"
>
<div dir="ltr" className="text-left">
<div className="font-extrabold text-slate-900">
{i + 1}. {med.drugName}{' '}
<span className="text-teal-700">
({med.dosage})
</span>
</div>
<div className="text-[11px] text-slate-600">
Sig: {med.frequency} — Duration: {med.duration}
</div>
</div>
{med.instructions && (
<div className="text-right text-[11px] font-semibold text-slate-700">
{med.instructions}
</div>
)}
</div>
))}
</div>
)}
</div>
)}
{/* Diagnostic Orders & Procedures */}
{(diagnostics.length > 0 || procedures.length > 0) && (
<div className="mt-4 space-y-2 border-t border-slate-200 pt-3 text-xs">
{diagnostics.length > 0 && (
<div>
<strong className="text-slate-800">
الفحوصات المطلوبة:{' '}
</strong>
<span>
{diagnostics.map((d) => d.name).join(' • ')}
</span>
</div>
)}
{procedures.length > 0 && (
<div>
<strong className="text-slate-800">
الإجراءات المنفّذة:{' '}
</strong>
<span>
{procedures.map((p) => p.name).join(' • ')}
</span>
</div>
)}
</div>
)}
{/* Attached 3D Anatomy Snapshot on Report */}
{printMode !== 'prescription_only' &&
anatomySnapshots.length > 0 && (
<div className="mt-4">
<div className="mb-1.5 text-[11px] font-bold text-slate-700">
التوضيح التشريحي المرفق (3D Anatomical Mapping):
</div>
<div className="grid grid-cols-2 gap-2">
{anatomySnapshots.slice(0, 2).map((snap) => (
<div
key={snap.id}
className="overflow-hidden rounded-lg border border-slate-200"
>
<img
src={snap.imageDataUrl}
alt={snap.caption || 'Anatomy'}
className="h-32 w-full bg-slate-900 object-contain"
/>
</div>
))}
</div>
</div>
)}
{/* Clinical Advice */}
{clinicalAdvice && (
<div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
<strong className="text-teal-800">إرشادات الطبيب: </strong>
<span>{clinicalAdvice}</span>
</div>
)}
</div>
{/* Footer: Signature, Stamp, QR & Clinic Address */}
<div className="mt-8 border-t border-slate-300 pt-3">
<div className="flex items-end justify-between text-xs">
<div className="flex items-center gap-2 text-slate-500">
<QrCode className="h-8 w-8 text-slate-700" />
<div className="text-[10px]">
<div>موثق إلكترونياً — LOGOS EMR</div>
<div>{settings.address} • {settings.phone}</div>
</div>
</div>
<div className="text-center">
<div className="font-bold text-slate-800">
توقيع وختم الطبيب
</div>
<div className="mt-1 text-[11px] text-teal-800">
{settings.doctorName}
</div>
</div>
</div>
</div>
</div>
</div>
)}
{/* ================================================================
SECTION F: CLINIC SETTINGS, SPECIALTIES & BACKUPS
================================================================ */}
{activeSection === 'settings' && (
<div className="mx-auto max-w-4xl space-y-5">
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-6 shadow-clinical">
<div className="mb-4 flex items-center gap-2.5 border-b border-clinic-border pb-3">
<Building2 className="h-5 w-5 text-teal-600" />
<h2 className="text-base font-extrabold text-clinic-ink">
إعدادات العيادة والاختصاص الطبي (18 اختصاصاً متكاملاً)
</h2>
</div>
<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
الاختصاص الطبي الرئيسي
</label>
<select
value={settings.specialtyId}
onChange={(e) =>
updateSettings({
specialtyId: normalizeSpecialtyId(e.target.value),
})
}
className="logos-input w-full"
>
{SPECIALTIES.map((sp) => (
<option key={sp.id} value={sp.id}>
{sp.nameAr} — {sp.nameEn}
</option>
))}
</select>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
اسم العيادة (عربي)
</label>
<input
type="text"
value={settings.clinicName}
onChange={(e) =>
updateSettings({ clinicName: e.target.value })
}
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
اسم الطبيب (عربي)
</label>
<input
type="text"
value={settings.doctorName}
onChange={(e) =>
updateSettings({ doctorName: e.target.value })
}
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
اللقب العلمي / الوصف
</label>
<input
type="text"
value={settings.doctorTitle}
onChange={(e) =>
updateSettings({ doctorTitle: e.target.value })
}
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
رسم الكشفية الافتراضي
</label>
<input
type="number"
value={settings.consultationFee}
onChange={(e) => {
const fee = Number(e.target.value) || 0;
updateSettings({ consultationFee: fee });
setConsultationFeeOverride(fee);
}}
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
العملة المعتمدة
</label>
<select
value={settings.currency}
onChange={(e) =>
updateSettings({
currency: e.target.value as 'IQD' | 'USD',
})
}
className="logos-input w-full"
>
<option value="IQD">دينار عراقي (IQD)</option>
<option value="USD">دولار أمريكي (USD)</option>
</select>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
عنوان العيادة
</label>
<input
type="text"
value={settings.address}
onChange={(e) =>
updateSettings({ address: e.target.value })
}
className="logos-input w-full"
/>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
رقم هاتف العيادة
</label>
<input
type="text"
value={settings.phone}
onChange={(e) =>
updateSettings({ phone: e.target.value })
}
className="logos-input w-full"
/>
</div>
</div>
{/* Theme & Backup Tools */}
<div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-clinic-border pt-4">
<div className="flex items-center gap-2">
<span className="text-xs font-bold text-clinic-ink">
مظهر النظام:
</span>
{(['light', 'dark', 'system'] as ThemeMode[]).map((tm) => (
<button
key={tm}
type="button"
onClick={() => updateSettings({ themeMode: tm })}
className={⁠rounded-xl px-3 py-1.5 text-xs font-bold transition ${ settings.themeMode === tm ? 'bg-teal-600 text-white' : 'border border-clinic-border bg-clinic-subtle text-clinic-secondary' }⁠}
>
{tm === 'light'
? 'نهاري'
: tm === 'dark'
? 'ليلي'
: 'تلقائي'}
</button>
))}
</div>
<div className="flex flex-wrap items-center gap-2">
<button
type="button"
onClick={handleExportFullBackup}
className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2 text-xs font-bold text-clinic-ink hover:border-teal-600/40"
>
<Download className="h-4 w-4 text-teal-600" />
<span>تصدير نسخة احتياطية JSON</span>
</button>
<label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2 text-xs font-bold text-clinic-ink hover:border-teal-600/40">
<Upload className="h-4 w-4 text-indigo-500" />
<span>استعادة نسخة</span>
<input
type="file"
accept=".json"
onChange={handleImportBackup}
className="hidden"
/>
</label>
</div>
</div>
</div>
</div>
)}
</main>
</div>
{/* Super Admin Owner Modal */}
<SuperAdminOwnerModal
isOpen={ownerModalOpen}
onClose={() => setOwnerModalOpen(false)}
currentClinicName={settings.clinicName}
/>
</div>
);
}
