'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
ShieldCheck,
KeyRound,
PlusCircle,
PauseCircle,
PlayCircle,
RotateCcw,
Trash2,
ArrowRight,
Search,
CheckCircle2,
AlertTriangle,
MonitorSmartphone,
Activity,
} from 'lucide-react';
import {
LicenseTier,
ManagedLicenseRecord,
SUBSCRIPTION_PLANS,
SuperAdminAuditLog,
calculatePlanQuotas,
} from '@/types/logos';
import { SPECIALTIES } from '@/data/specialties';
const LICENSES_STORAGE_KEY = 'logos_master_licenses_v2';
const AUDIT_STORAGE_KEY = 'logos_master_audit_v2';
function createKey(tier: LicenseTier): string {
const code = tier.toUpperCase().slice(0, 3);
const rand = () => Math.random().toString(36).substring(2, 6).toUpperCase();
return `LOGOS-${code}-${rand()}-${rand()}`;

}
export default function MasterControlPage() {
const [mounted, setMounted] = useState(false);
const [licenses, setLicenses] = useState<ManagedLicenseRecord[]>([]);
const [auditLogs, setAuditLogs] = useState<SuperAdminAuditLog[]>([]);
const [searchQuery, setSearchQuery] = useState('');
// New license form state
const [clinicName, setClinicName] = useState('');
const [doctorName, setDoctorName] = useState('');
const [doctorPhone, setDoctorPhone] = useState('');
const [governorate, setGovernorate] = useState('بغداد');
const [tier, setTier] = useState<LicenseTier>('pro_ai');
const [months, setMonths] = useState(12);
useEffect(() => {
setMounted(true);
try {
const savedLic = localStorage.getItem(LICENSES_STORAGE_KEY);
if (savedLic) {
setLicenses(JSON.parse(savedLic));
} else {
const quotas = calculatePlanQuotas('pro_ai');
const now = new Date();
const nextYear = new Date(now);
nextYear.setFullYear(nextYear.getFullYear() + 1);
const seed: ManagedLicenseRecord[] = [
{
id: 'lic-demo-01',
licenseKey: 'LOGOS-PRO-2026-DEMO',
clinicName: 'عيادة LOGOS التخصصية الرئيسية',
doctorName: 'د. سيف الدين الكاظمي',
doctorPhone: '07701234567',
governorate: 'ديالى',
tier: 'pro_ai',
status: 'active',
quotas,
usage: {
aiScribesUsed: 42,
whatsappMessagesUsed: 185,
activeStaffSeats: 2,
},
maxDevices: quotas.maxDevices,
boundDeviceIds: ['DEV-MAIN-01'],
issuedAt: now.toISOString(),
expiresAt: nextYear.toISOString(),
},
];
setLicenses(seed);
localStorage.setItem(LICENSES_STORAGE_KEY, JSON.stringify(seed));
}
const savedAudit = localStorage.getItem(AUDIT_STORAGE_KEY);
if (savedAudit) {
setAuditLogs(JSON.parse(savedAudit));
}
} catch {
// ignore storage errors
}
}, []);
const persistLicenses = (
next: ManagedLicenseRecord[],
auditEntry?: Omit<SuperAdminAuditLog, 'id' | 'timestamp'>
) => {
setLicenses(next);
try {
localStorage.setItem(LICENSES_STORAGE_KEY, JSON.stringify(next));
if (auditEntry) {
const entry: SuperAdminAuditLog = {
...auditEntry,
id: ⁠aud-${Date.now()}⁠,
timestamp: new Date().toISOString(),
};
const nextAudit = [entry, ...auditLogs].slice(0, 50);
setAuditLogs(nextAudit);
localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(nextAudit));
}
} catch {
// ignore
}
};
const handleIssue = (e: React.FormEvent) => {
e.preventDefault();
const quotas = calculatePlanQuotas(tier);
const now = new Date();
const exp = new Date(now);
exp.setMonth(exp.getMonth() + months);
const record: ManagedLicenseRecord = {
id: ⁠lic-${Date.now()}⁠,
licenseKey: createKey(tier),
clinicName: clinicName.trim() || 'عيادة جديدة',
doctorName: doctorName.trim() || 'طبيب مشترك',
doctorPhone: doctorPhone.trim() || '-',
governorate,
tier,
status: 'active',
quotas,
usage: { aiScribesUsed: 0, whatsappMessagesUsed: 0, activeStaffSeats: 1 },
maxDevices: quotas.maxDevices,
boundDeviceIds: [],
issuedAt: now.toISOString(),
expiresAt: exp.toISOString(),
};
persistLicenses([record, ...licenses], {
action: 'ISSUE_LICENSE',
licenseKey: record.licenseKey,
clinicName: record.clinicName,
details: ⁠إصدار باقة ${quotas.planName} لمدة ${months} شهر⁠,
});
setClinicName('');
setDoctorName('');
setDoctorPhone('');
};
const toggleStatus = (record: ManagedLicenseRecord) => {
const nextStatus = record.status === 'active' ? 'suspended' : 'active';
const next = licenses.map((l) =>
l.id === record.id ? { ...l, status: nextStatus as ManagedLicenseRecord['status'] } : l
);
persistLicenses(next, {
action: nextStatus === 'suspended' ? 'SUSPEND_LICENSE' : 'ACTIVATE_LICENSE',
licenseKey: record.licenseKey,
clinicName: record.clinicName,
details: nextStatus === 'suspended' ? 'تعليق الترخيص مؤقتاً' : 'إعادة تفعيل الترخيص',
});
};
const resetQuota = (record: ManagedLicenseRecord) => {
const next = licenses.map((l) =>
l.id === record.id
? {
...l,
usage: { ...l.usage, aiScribesUsed: 0, whatsappMessagesUsed: 0 },
}
: l
);
persistLicenses(next, {
action: 'RESET_QUOTA',
licenseKey: record.licenseKey,
clinicName: record.clinicName,
details: 'تصفير عدادات الذكاء السريري والواتساب',
});
};
const unbindDevices = (record: ManagedLicenseRecord) => {
const next = licenses.map((l) =>
l.id === record.id ? { ...l, boundDeviceIds: [] } : l
);
persistLicenses(next, {
action: 'UNBIND_DEVICES',
licenseKey: record.licenseKey,
clinicName: record.clinicName,
details: 'فك ربط كافة الأجهزة الموثقة',
});
};
const remoteWipe = (record: ManagedLicenseRecord) => {
const next = licenses.map((l) =>
l.id === record.id
? {
...l,
status: 'wiped' as const,
remoteWipeTriggeredAt: new Date().toISOString(),
wipeReason: 'Remote wipe executed from Master Control',
}
: l
);
persistLicenses(next, {
action: 'REMOTE_WIPE',
licenseKey: record.licenseKey,
clinicName: record.clinicName,
details: 'إصدار أمر المسح الأمني عن بُعد',
});
};
const filteredLicenses = useMemo(() => {
const q = searchQuery.trim().toLowerCase();
if (!q) return licenses;
return licenses.filter((l) =>
⁠${l.clinicName} ${l.doctorName} ${l.licenseKey} ${l.governorate || ''}⁠
.toLowerCase()
.includes(q)
);
}, [licenses, searchQuery]);
if (!mounted) {
return (
<div className="flex min-h-screen items-center justify-center bg-clinic-canvas p-6 text-sm text-clinic-secondary">
جاري تحميل غرفة تحكم المالك...
</div>
);
}
const activeCount = licenses.filter((l) => l.status === 'active').length;
return (
<div className="min-h-screen bg-clinic-canvas px-4 py-6 text-clinic-ink sm:px-6 lg:px-8">
<div className="mx-auto max-w-6xl space-y-6">
{/* Top Bar */}
<div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<div className="flex items-center gap-3">
<div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
<ShieldCheck className="h-6 w-6" />
</div>
<div>
<h1 className="text-lg font-extrabold text-clinic-ink">
لوحة التحكم المركزية للمالك — LOGOS Master Control
</h1>
<p className="text-xs text-clinic-secondary">
إدارة التراخيص، الحصص الشهرية، الأجهزة المرتبطة، ودعم {SPECIALTIES.length} اختصاصاً طبياً
</p>
</div>
</div>
<Link
href="/"
className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-4 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600/40"
>
<ArrowRight className="h-4 w-4 text-teal-600" />
<span>العودة لواجهة العيادة</span>
</Link>
</div>
{/* KPI Cards */}
<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="text-xs font-semibold text-clinic-secondary">
التراخيص النشطة
</div>
<div className="mt-1 flex items-baseline justify-between">
<span className="text-2xl font-extrabold text-teal-600">
{activeCount} / {licenses.length}
</span>
<CheckCircle2 className="h-5 w-5 text-teal-600" />
</div>
</div>
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="text-xs font-semibold text-clinic-secondary">
الاختصاصات السريرية المدمجة
</div>
<div className="mt-1 flex items-baseline justify-between">
<span className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
{SPECIALTIES.length}
</span>
<Activity className="h-5 w-5 text-indigo-500" />
</div>
</div>
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="text-xs font-semibold text-clinic-secondary">
الباقات المعتمدة
</div>
<div className="mt-1 flex items-baseline justify-between">
<span className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
{SUBSCRIPTION_PLANS.length} باقات
</span>
<KeyRound className="h-5 w-5 text-amber-500" />
</div>
</div>
</div>
{/* Issue New License Form */}
<form
onSubmit={handleIssue}
className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical"
>
<div className="mb-4 flex items-center gap-2 text-sm font-bold text-clinic-ink">
<PlusCircle className="h-4 w-4 text-teal-600" />
<span>إصدار مفتاح ترخيص جديد</span>
</div>
<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
<input
type="text"
required
value={clinicName}
onChange={(e) => setClinicName(e.target.value)}
placeholder="اسم العيادة"
className="logos-input"
/>
<input
type="text"
required
value={doctorName}
onChange={(e) => setDoctorName(e.target.value)}
placeholder="اسم الطبيب"
className="logos-input"
/>
<input
type="text"
value={doctorPhone}
onChange={(e) => setDoctorPhone(e.target.value)}
placeholder="رقم الهاتف"
className="logos-input"
/>
<input
type="text"
value={governorate}
onChange={(e) => setGovernorate(e.target.value)}
placeholder="المحافظة"
className="logos-input"
/>
<select
value={tier}
onChange={(e) => setTier(e.target.value as LicenseTier)}
className="logos-input"
>
<option value="starter">Starter</option>
<option value="pro">Pro Clinic</option>
<option value="pro_ai">Pro AI</option>
<option value="enterprise">Enterprise</option>
</select>
<div className="flex gap-2">
<input
type="number"
min={1}
max={60}
value={months}
onChange={(e) => setMonths(Number(e.target.value) || 12)}
className="logos-input w-20"
title="الأشهر"
/>
<button
type="submit"
className="flex-1 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
>
إصدار
</button>
</div>
</div>
</form>
{/* Licenses Table */}
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
<h2 className="text-sm font-bold text-clinic-ink">
سجل العيادات والتراخيص
</h2>
<div className="relative w-full sm:w-72">
<Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-clinic-muted" />
<input
type="text"
value={searchQuery}
onChange={(e) => setSearchQuery(e.target.value)}
placeholder="بحث بالعيادة، الطبيب، أو المفتاح..."
className="logos-input w-full pr-9"
/>
</div>
</div>
<div className="overflow-x-auto">
<table className="w-full text-right text-xs">
<thead>
<tr className="border-b border-clinic-border text-clinic-secondary">
<th className="py-2.5 pr-2">العيادة والطبيب</th>
<th className="py-2.5">مفتاح الترخيص</th>
<th className="py-2.5">الباقة والحصص</th>
<th className="py-2.5">الحالة</th>
<th className="py-2.5 pl-2 text-left">إجراءات</th>
</tr>
</thead>
<tbody className="divide-y divide-clinic-border">
{filteredLicenses.map((lic) => (
<tr key={lic.id} className="hover:bg-clinic-subtle/50">
<td className="py-3 pr-2">
<div className="font-bold text-clinic-ink">
{lic.clinicName}
</div>
<div className="text-[11px] text-clinic-secondary">
{lic.doctorName} • {lic.governorate || '-'}
</div>
</td>
<td className="py-3 font-mono text-[11px] font-bold text-teal-700 dark:text-teal-300">
{lic.licenseKey}
</td>
<td className="py-3">
<div className="font-semibold">{lic.quotas.planName}</div>
<div className="text-[11px] text-clinic-secondary">
AI: {lic.usage.aiScribesUsed}/{lic.quotas.aiScribeMonthlyLimit} •
أجهزة: {lic.boundDeviceIds.length}/{lic.maxDevices}
</div>
</td>
<td className="py-3">
<span
className={⁠inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${ lic.status === 'active' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : lic.status === 'suspended' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300' }⁠}
>
{lic.status === 'active'
? 'نشط'
: lic.status === 'suspended'
? 'معلّق'
: 'ممسوح / منتهي'}
</span>
</td>
<td className="py-3 pl-2">
<div className="flex items-center justify-end gap-1.5">
<button
type="button"
onClick={() => toggleStatus(lic)}
title={lic.status === 'active' ? 'تعليق' : 'تفعيل'}
className="rounded-lg border border-clinic-border p-1.5 text-clinic-secondary transition hover:border-teal-600 hover:text-teal-600"
>
{lic.status === 'active' ? (
<PauseCircle className="h-4 w-4" />
) : (
<PlayCircle className="h-4 w-4" />
)}
</button>
<button
type="button"
onClick={() => resetQuota(lic)}
title="تصفير الحصص"
className="rounded-lg border border-clinic-border p-1.5 text-clinic-secondary transition hover:border-indigo-500 hover:text-indigo-500"
>
<RotateCcw className="h-4 w-4" />
</button>
<button
type="button"
onClick={() => unbindDevices(lic)}
title="فك ربط الأجهزة"
className="rounded-lg border border-clinic-border p-1.5 text-clinic-secondary transition hover:border-amber-500 hover:text-amber-500"
>
<MonitorSmartphone className="h-4 w-4" />
</button>
<button
type="button"
onClick={() => remoteWipe(lic)}
title="مسح أمني عن بُعد"
className="rounded-lg border border-clinic-border p-1.5 text-rose-600 transition hover:bg-rose-500/10"
>
<Trash2 className="h-4 w-4" />
</button>
</div>
</td>
</tr>
))}
</tbody>
</table>
</div>
</div>
{/* Audit Log */}
{auditLogs.length > 0 && (
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
<div className="mb-3 flex items-center gap-2 text-sm font-bold text-clinic-ink">
<AlertTriangle className="h-4 w-4 text-amber-500" />
<span>سجل تدقيق عمليات المالك</span>
</div>
<div className="space-y-2">
{auditLogs.slice(0, 8).map((log) => (
<div
key={log.id}
className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-clinic-subtle/70 px-3 py-2 text-xs"
>
<div>
<span className="font-bold text-clinic-ink">
{log.clinicName}
</span>{' '}
<span className="font-mono text-[11px] text-teal-700 dark:text-teal-300">
({log.licenseKey})
</span>{' '}
— <span className="text-clinic-secondary">{log.details}</span>
</div>
<span className="text-[11px] text-clinic-muted">
{new Date(log.timestamp).toLocaleString('ar-IQ')}
</span>
</div>
))}
</div>
</div>
)}
</div>
</div>
);
}
