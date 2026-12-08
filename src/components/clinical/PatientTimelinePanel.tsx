'use client';

import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, ChevronDown, ChevronUp, FileText, FlaskConical, History, Info, Pencil, Plus, Stethoscope } from 'lucide-react';
import type { UnifiedPatient } from '@/types/clinic-platform';
import {
  ageYears,
  labFlag,
  labKey,
  labSeries,
  latestVersion,
  patientLabs,
  patientVisits,
  significantChanges,
  vitalSeries,
  VITAL_LABEL,
  type LabResult,
  type MeasuredVitals,
  type SignedVisit,
  type VisitVersion,
} from '@/lib/clinical/visits';
import { TrendChart } from './TrendChart';
import { ReportReaderPanel, type ReportLabInput } from './ReportReaderPanel';

type Result = Promise<{ ok: boolean; error?: string }>;

interface Props {
  isAr: boolean;
  patient: UnifiedPatient;
  visits: SignedVisit[];
  labs: LabResult[];
  today: string;
  canWrite: boolean;
  amendingVisitId?: string;
  onCorrect: (visit: SignedVisit) => void;
  onAddLab: (input: ReportLabInput) => Result;
  onVoidLab: (input: { id: string; reason: string }) => Result;
}

type Tab = 'visits' | 'vitals' | 'labs';

const VITAL_KEYS: Array<keyof MeasuredVitals> = ['systolic', 'diastolic', 'hr', 'temp', 'spo2', 'weightKg', 'rbs'];

function VersionBody({ v, isAr }: { v: VisitVersion; isAr: boolean }) {
  const c = v.content;
  const rows: Array<[string, string]> = [
    [isAr ? 'الشكوى' : 'Complaint', c.chiefComplaint],
    [isAr ? 'القصة المرضية' : 'History', c.historyOfPresentIllness],
    [isAr ? 'السوابق' : 'Past history', c.pastMedicalHistory],
    [isAr ? 'الفحص' : 'Examination', c.examinationNotes],
    [
      isAr ? 'العلامات الحيوية' : 'Vitals',
      [
        c.vitals.bp && `BP ${c.vitals.bp}`,
        c.vitals.hr && `HR ${c.vitals.hr}`,
        c.vitals.temp && `T ${c.vitals.temp}`,
        c.vitals.spo2 && `SpO₂ ${c.vitals.spo2}`,
        c.vitals.weightKg && `${c.vitals.weightKg} kg`,
        c.vitals.rbs && `RBS ${c.vitals.rbs}`,
      ]
        .filter(Boolean)
        .join(' · '),
    ],
    [isAr ? 'التشخيص' : 'Diagnosis', [c.diagnosisPrimary, c.diagnosisIcd10 && `(${c.diagnosisIcd10})`].filter(Boolean).join(' ')],
    [isAr ? 'التشخيص التفريقي' : 'Differential', c.differentialDiagnosis],
    [
      isAr ? 'الفحوصات المطلوبة' : 'Investigations',
      [...c.investigations.lab, ...c.investigations.radiology, ...c.investigations.histopathology, ...c.investigations.procedures].join('، '),
    ],
    [isAr ? 'النصائح' : 'Advice', c.clinicalAdvice ?? ''],
    [isAr ? 'الإحالة' : 'Referral', [c.referralTo, c.referralReason].filter(Boolean).join(' — ')],
  ];
  return (
    <div className="space-y-1.5 text-xs">
      {rows
        .filter(([, val]) => val)
        .map(([k, val]) => (
          <div key={k} className="grid grid-cols-[7rem_1fr] gap-2">
            <span className="font-bold text-[var(--clinic-secondary)]">{k}</span>
            <span className="whitespace-pre-wrap text-[var(--clinic-ink)]">{val}</span>
          </div>
        ))}
      {c.prescriptionItems.length > 0 && (
        <div className="grid grid-cols-[7rem_1fr] gap-2">
          <span className="font-bold text-[var(--clinic-secondary)]">{isAr ? 'الوصفة' : 'Prescription'}</span>
          <ul className="space-y-0.5">
            {c.prescriptionItems.map((r) => (
              <li key={r.id} className="text-[var(--clinic-ink)]">
                <span className="font-bold">{r.drugName}</span> {[r.dosage, r.frequency, r.duration].filter(Boolean).join(' · ')}
                {r.instructions && <span className="text-[var(--clinic-muted)]"> — {r.instructions}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {v.review && v.review.acknowledgements.length > 0 && (
        <div className="grid grid-cols-[7rem_1fr] gap-2">
          <span className="font-bold text-[var(--alert-critical)]">{isAr ? 'ملاحظات حرجة' : 'Critical findings'}</span>
          <ul className="space-y-0.5">
            {v.review.acknowledgements.map((a) => {
              const f = v.review!.findings.find((x) => x.id === a.findingId);
              return (
                <li key={a.findingId} className="text-[var(--clinic-ink)]">
                  <span className="font-bold">{f ? (isAr ? f.titleAr : f.titleEn) : a.findingId}</span>
                  <span className="text-[var(--clinic-muted)]">
                    {' — '}
                    {isAr ? 'سبب المتابعة: ' : 'Reason to continue: '}
                    {a.reason}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {v.review?.noKnownAllergiesConfirmed && (
        <p className="text-[var(--clinic-muted)]">{isAr ? 'أكّد الطبيب: لا حساسية دوائية معروفة.' : 'Doctor confirmed: no known drug allergies.'}</p>
      )}
    </div>
  );
}

function VisitItem({ visit, isAr, canWrite, amending, onCorrect }: { visit: SignedVisit; isAr: boolean; canWrite: boolean; amending: boolean; onCorrect: () => void }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(visit.versions.length - 1);
  const latest = latestVersion(visit);
  const v = visit.versions[Math.min(shown, visit.versions.length - 1)];
  return (
    <li className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)]">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start">
        <span className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
          <span className="font-mono font-bold text-[var(--clinic-secondary)]">{visit.date}</span>
          <span className="truncate font-bold text-[var(--clinic-ink)]">
            {latest.content.diagnosisPrimary || latest.content.chiefComplaint || (isAr ? 'زيارة' : 'Visit')}
          </span>
          {latest.content.prescriptionItems.length > 0 && (
            <span className="text-[var(--clinic-muted)]">
              {latest.content.prescriptionItems.length} {isAr ? 'دواء' : 'drugs'}
            </span>
          )}
          {visit.versions.length > 1 && (
            <span className="rounded bg-[var(--alert-warning-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--alert-warning)]">
              {isAr ? `مُصحّحة (${visit.versions.length - 1})` : `Corrected (${visit.versions.length - 1})`}
            </span>
          )}
          {amending && (
            <span className="rounded bg-[var(--clinic-accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--clinic-accent)]">
              {isAr ? 'قيد التصحيح' : 'Being corrected'}
            </span>
          )}
        </span>
        {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
      </button>
      {open && (
        <div className="space-y-3 border-t border-[var(--clinic-border)] px-3 py-3">
          {visit.versions.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {visit.versions.map((ver, i) => (
                <button
                  key={ver.version}
                  type="button"
                  onClick={() => setShown(i)}
                  className={`rounded-lg px-2 py-1 font-bold ${i === shown ? 'logos-btn-primary' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'}`}
                >
                  {isAr ? `النسخة ${ver.version}` : `Version ${ver.version}`}
                </button>
              ))}
            </div>
          )}
          <p className="text-[11px] text-[var(--clinic-muted)]">
            {isAr ? 'وقّعها' : 'Signed by'} {v.signedBy} · {new Date(v.signedAt).toLocaleString(isAr ? 'ar-IQ' : 'en-GB')}
            {v.reason && (
              <>
                {' · '}
                <span className="font-bold text-[var(--alert-warning)]">
                  {isAr ? 'سبب التصحيح: ' : 'Correction reason: '}
                  {v.reason}
                </span>
              </>
            )}
          </p>
          <VersionBody v={v} isAr={isAr} />
          {canWrite && !amending && (
            <button
              type="button"
              onClick={onCorrect}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--clinic-subtle)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              {isAr ? 'تصحيح هذه الزيارة' : 'Correct this visit'}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

const EMPTY_LAB = { test: '', value: '', unit: '', refLow: '', refHigh: '', date: '' };

/** The patient's signed visits, rule-based changes, and vitals and lab trends. */
export function PatientTimelinePanel({ isAr, patient, visits, labs, today, canWrite, amendingVisitId, onCorrect, onAddLab, onVoidLab }: Props) {
  const [tab, setTab] = useState<Tab>('visits');
  const [showAllChanges, setShowAllChanges] = useState(false);
  const [vitalKey, setVitalKey] = useState<keyof MeasuredVitals>('systolic');
  const [labTest, setLabTest] = useState('');
  const [labForm, setLabForm] = useState({ ...EMPTY_LAB, date: today });
  const [labBusy, setLabBusy] = useState(false);
  const [labError, setLabError] = useState<string | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);

  const mine = useMemo(() => patientVisits(visits, patient.id), [visits, patient.id]);
  const myLabs = useMemo(() => patientLabs(labs, patient.id), [labs, patient.id]);
  const age = ageYears(patient, today);
  const changes = useMemo(() => significantChanges(visits, labs, patient.id, age !== undefined && age >= 18), [visits, labs, patient.id, age]);
  const vitalsWithData = VITAL_KEYS.filter((k) => vitalSeries(visits, patient.id, k).length > 0);
  const tests = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of myLabs) m.set(labKey(l.test), l.test);
    return Array.from(m.values());
  }, [myLabs]);
  const activeVital = vitalsWithData.includes(vitalKey) ? vitalKey : vitalsWithData[0];
  const activeTest = tests.find((t) => labKey(t) === labKey(labTest)) ?? tests[tests.length - 1];

  const submitLab = async (e: React.FormEvent) => {
    e.preventDefault();
    setLabError(null);
    const value = Number(labForm.value.replace(',', '.'));
    if (!labForm.test.trim() || labForm.value.trim() === '' || !Number.isFinite(value)) {
      setLabError(isAr ? 'اكتب اسم الفحص والنتيجة كرقم.' : 'Enter the test name and a numeric result.');
      return;
    }
    setLabBusy(true);
    const res = await onAddLab({
      id: `lab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      patientId: patient.id,
      test: labForm.test.trim(),
      value,
      unit: labForm.unit.trim(),
      refLow: labForm.refLow.trim() === '' ? undefined : Number(labForm.refLow.replace(',', '.')),
      refHigh: labForm.refHigh.trim() === '' ? undefined : Number(labForm.refHigh.replace(',', '.')),
      date: labForm.date,
    });
    setLabBusy(false);
    if (!res.ok) {
      setLabError(res.error || (isAr ? 'تعذر الحفظ.' : 'Could not save.'));
      return;
    }
    setLabTest(labForm.test.trim());
    // Keep the date: results usually come in batches from one report.
    setLabForm((f) => ({ ...EMPTY_LAB, date: f.date }));
  };

  const voidLab = async (l: LabResult) => {
    const reason = window.prompt(isAr ? `لماذا النتيجة خاطئة؟ (${l.test} ${l.value})` : `Why is this result wrong? (${l.test} ${l.value})`);
    if (!reason) return;
    const res = await onVoidLab({ id: l.id, reason });
    if (!res.ok) window.alert(res.error || (isAr ? 'تعذر الحفظ.' : 'Could not save.'));
  };

  const shownChanges = showAllChanges ? changes : changes.slice(0, 6);
  const tabBtn = (t: Tab, icon: React.ReactNode, label: string, count?: number) => (
    <button
      type="button"
      onClick={() => setTab(t)}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${tab === t ? 'logos-btn-primary' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'}`}
    >
      {icon}
      {label}
      {count !== undefined && <span className="opacity-70">{count}</span>}
    </button>
  );

  return (
    <section className="logos-card space-y-4 p-4" aria-label={isAr ? 'السجل الزمني للمريض' : 'Patient timeline'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
          <History className="h-4 w-4 text-[var(--clinic-accent)]" />
          {isAr ? 'السجل الزمني' : 'Patient timeline'}
        </h3>
        <p className="text-[11px] text-[var(--clinic-muted)]">
          {mine.length > 0
            ? isAr
              ? `${mine.length} زيارة موقّعة · آخرها ${mine[0].date}`
              : `${mine.length} signed visits · last ${mine[0].date}`
            : isAr
              ? 'لا توجد زيارات موقّعة بعد.'
              : 'No signed visits yet.'}
        </p>
      </div>

      {(patient.allergies.length > 0 || patient.chronicConditions.length > 0) && (
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {patient.allergies.map((a) => (
            <span key={`a-${a}`} className="inline-flex items-center gap-1 rounded-full bg-[var(--alert-danger-soft)] px-2 py-0.5 font-bold text-[var(--alert-critical)]">
              <AlertTriangle className="h-3 w-3" />
              {isAr ? 'حساسية' : 'Allergy'}: {a}
            </span>
          ))}
          {patient.chronicConditions.map((c) => (
            <span key={`c-${c}`} className="rounded-full bg-[var(--clinic-subtle)] px-2 py-0.5 font-bold text-[var(--clinic-secondary)]">
              {c}
            </span>
          ))}
        </div>
      )}

      {changes.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-black text-[var(--clinic-secondary)]">
            {isAr ? 'تغييرات مهمة (حسب قواعد ثابتة)' : 'Significant changes (fixed rules)'}
          </h4>
          <ul className="space-y-1">
            {shownChanges.map((c, i) => (
              <li
                key={`${c.sourceId}-${c.kind}-${i}`}
                className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                  c.severity === 'important' ? 'bg-[var(--alert-warning-soft)] text-[var(--clinic-ink)]' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'
                }`}
              >
                {c.severity === 'important' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--alert-warning)]" />
                ) : (
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  <span className="font-bold">{c.severity === 'important' ? (isAr ? 'مهم' : 'Important') : isAr ? 'للعلم' : 'Note'}</span>
                  {' · '}
                  <span className="font-mono text-[11px]">{c.date}</span> · {isAr ? c.ar : c.en}
                </span>
              </li>
            ))}
          </ul>
          {changes.length > 6 && (
            <button type="button" onClick={() => setShowAllChanges((s) => !s)} className="text-[11px] font-bold text-[var(--clinic-accent)] hover:underline">
              {showAllChanges ? (isAr ? 'عرض أقل' : 'Show fewer') : isAr ? `عرض الكل (${changes.length})` : `Show all (${changes.length})`}
            </button>
          )}
          {age === undefined || age < 18 ? (
            <p className="text-[10px] text-[var(--clinic-muted)]">
              {isAr
                ? 'حدود العلامات الحيوية للبالغين لا تُطبّق على من هم دون 18 سنة أو مجهولي العمر.'
                : 'Adult vital-sign limits are not applied under 18 or when the age is unknown.'}
            </p>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {tabBtn('visits', <Stethoscope className="h-3.5 w-3.5" />, isAr ? 'الزيارات' : 'Visits', mine.length)}
        {tabBtn('vitals', <Activity className="h-3.5 w-3.5" />, isAr ? 'العلامات الحيوية' : 'Vitals')}
        {tabBtn('labs', <FlaskConical className="h-3.5 w-3.5" />, isAr ? 'التحاليل' : 'Lab results', myLabs.length)}
      </div>

      {tab === 'visits' &&
        (mine.length === 0 ? (
          <p className="text-xs text-[var(--clinic-muted)]">
            {isAr
              ? 'تظهر هنا كل زيارة بعد "إنهاء المعاينة وتوقيعها". الزيارة الموقّعة لا تُعدّل، بل تُصحّح بنسخة جديدة مع السبب.'
              : 'Each visit appears here once it is finished and signed. A signed visit is never edited; it is corrected with a new version and a reason.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {mine.map((v) => (
              <VisitItem key={v.id} visit={v} isAr={isAr} canWrite={canWrite} amending={amendingVisitId === v.id} onCorrect={() => onCorrect(v)} />
            ))}
          </ul>
        ))}

      {tab === 'vitals' &&
        (activeVital === undefined ? (
          <p className="text-xs text-[var(--clinic-muted)]">{isAr ? 'لا توجد علامات حيوية في الزيارات الموقّعة.' : 'No vitals in signed visits yet.'}</p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {vitalsWithData.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setVitalKey(k)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${k === activeVital ? 'logos-btn-primary' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'}`}
                >
                  {VITAL_LABEL[k][isAr ? 0 : 1]}
                </button>
              ))}
            </div>
            <TrendChart
              points={vitalSeries(visits, patient.id, activeVital)}
              unit={VITAL_LABEL[activeVital][2]}
              isAr={isAr}
              title={VITAL_LABEL[activeVital][isAr ? 0 : 1]}
            />
          </div>
        ))}

      {tab === 'labs' && (
        <div className="space-y-3">
          {canWrite && !readerOpen && (
            <button
              type="button"
              onClick={() => setReaderOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-accent)] hover:bg-[var(--clinic-subtle)]"
            >
              <FileText className="h-3.5 w-3.5" />
              {isAr ? 'قراءة تقرير مختبر أو أشعة' : 'Read a lab or radiology report'}
            </button>
          )}
          {canWrite && readerOpen && <ReportReaderPanel isAr={isAr} patientId={patient.id} today={today} onAddLab={onAddLab} onClose={() => setReaderOpen(false)} />}
          {canWrite && (
            <form onSubmit={submitLab} className="grid gap-2 rounded-xl bg-[var(--clinic-subtle)] p-3 sm:grid-cols-6">
              <input
                list="logos-lab-tests"
                value={labForm.test}
                onChange={(e) => setLabForm({ ...labForm, test: e.target.value })}
                placeholder={isAr ? 'الفحص (مثل HbA1c)' : 'Test (e.g. HbA1c)'}
                className="logos-input text-xs sm:col-span-2"
                aria-label={isAr ? 'اسم الفحص' : 'Test name'}
              />
              <datalist id="logos-lab-tests">
                {tests.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              <input value={labForm.value} onChange={(e) => setLabForm({ ...labForm, value: e.target.value })} inputMode="decimal" dir="ltr" placeholder={isAr ? 'النتيجة' : 'Result'} className="logos-input text-xs" aria-label={isAr ? 'النتيجة' : 'Result'} />
              <input value={labForm.unit} onChange={(e) => setLabForm({ ...labForm, unit: e.target.value })} dir="ltr" placeholder={isAr ? 'الوحدة' : 'Unit'} className="logos-input text-xs" aria-label={isAr ? 'الوحدة' : 'Unit'} />
              <input value={labForm.refLow} onChange={(e) => setLabForm({ ...labForm, refLow: e.target.value })} inputMode="decimal" dir="ltr" placeholder={isAr ? 'الحد الأدنى' : 'Range low'} className="logos-input text-xs" aria-label={isAr ? 'الحد الأدنى للمدى' : 'Reference range low'} />
              <input value={labForm.refHigh} onChange={(e) => setLabForm({ ...labForm, refHigh: e.target.value })} inputMode="decimal" dir="ltr" placeholder={isAr ? 'الحد الأعلى' : 'Range high'} className="logos-input text-xs" aria-label={isAr ? 'الحد الأعلى للمدى' : 'Reference range high'} />
              <input type="date" value={labForm.date} max={today} onChange={(e) => setLabForm({ ...labForm, date: e.target.value })} className="logos-input text-xs sm:col-span-2" aria-label={isAr ? 'تاريخ النتيجة' : 'Result date'} />
              <p className="self-center text-[10px] text-[var(--clinic-muted)] sm:col-span-3">
                {isAr ? 'المدى المرجعي كما هو مطبوع في تقرير المختبر نفسه.' : 'Reference range as printed on the lab report itself.'}
              </p>
              <button type="submit" disabled={labBusy} className="logos-btn-primary inline-flex items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50">
                <Plus className="h-3.5 w-3.5" />
                {isAr ? 'إضافة' : 'Add'}
              </button>
              {labError && <p className="text-xs font-bold text-[var(--alert-critical)] sm:col-span-6">{labError}</p>}
            </form>
          )}
          {tests.length > 0 && activeTest && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {tests.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setLabTest(t)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${labKey(t) === labKey(activeTest) ? 'logos-btn-primary' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)]'}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <TrendChart
                points={labSeries(labs, patient.id, activeTest)}
                unit={myLabs.filter((l) => labKey(l.test) === labKey(activeTest)).slice(-1)[0]?.unit ?? ''}
                isAr={isAr}
                title={activeTest}
              />
            </div>
          )}
          {myLabs.length === 0 ? (
            <p className="text-xs text-[var(--clinic-muted)]">{isAr ? 'لا توجد نتائج تحاليل بعد.' : 'No lab results yet.'}</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[var(--clinic-muted)]">
                  <th className="py-1 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-1 text-start">{isAr ? 'الفحص' : 'Test'}</th>
                  <th className="py-1 text-start">{isAr ? 'النتيجة' : 'Result'}</th>
                  <th className="py-1 text-start">{isAr ? 'المدى' : 'Range'}</th>
                  <th className="py-1 text-start">{isAr ? 'التقييم' : 'Flag'}</th>
                  <th className="py-1" />
                </tr>
              </thead>
              <tbody>
                {[...myLabs].reverse().map((l) => {
                  const f = labFlag(l);
                  return (
                    <tr key={l.id} className="border-t border-[var(--clinic-border)]">
                      <td className="py-1 font-mono">{l.date}</td>
                      <td className="py-1 font-bold">
                        {l.test}
                        {l.source && (
                          <span
                            title={`${isAr ? 'من التقرير' : 'From report'}: ${l.source.fileName} · SHA-256 ${l.source.sha256.slice(0, 12)}…`}
                            className="ms-1 inline-flex align-middle text-[var(--clinic-muted)]"
                          >
                            <FileText className="h-3 w-3" aria-label={isAr ? 'مقروءة من تقرير' : 'Read from a report'} />
                          </span>
                        )}
                      </td>
                      <td className="py-1" dir="ltr">
                        {l.value} {l.unit}
                      </td>
                      <td className="py-1 text-[var(--clinic-muted)]" dir="ltr">
                        {l.refLow !== undefined || l.refHigh !== undefined ? `${l.refLow ?? '…'}–${l.refHigh ?? '…'}` : '—'}
                      </td>
                      <td className="py-1">
                        {f === 'high' || f === 'low' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[var(--alert-critical)]">
                            <AlertTriangle className="h-3 w-3" />
                            {f === 'high' ? (isAr ? 'مرتفع' : 'High') : isAr ? 'منخفض' : 'Low'}
                          </span>
                        ) : f === 'normal' ? (
                          <span className="text-[var(--clinic-secondary)]">{isAr ? 'ضمن المدى' : 'In range'}</span>
                        ) : (
                          <span className="text-[var(--clinic-muted)]">{isAr ? 'بلا مدى' : 'No range'}</span>
                        )}
                      </td>
                      <td className="py-1 text-end">
                        {canWrite && (
                          <button type="button" onClick={() => void voidLab(l)} className="text-[11px] font-bold text-[var(--clinic-muted)] hover:text-[var(--alert-critical)]">
                            {isAr ? 'إدخال خاطئ' : 'Entered in error'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
