'use client';
import React, { useEffect, useState } from 'react';
import {
ShieldCheck,
X,
KeyRound,
Copy,
CheckCircle2,
ExternalLink,
RefreshCw,
} from 'lucide-react';
import Link from 'next/link';
import {
LicenseTier,
ManagedLicenseRecord,
calculatePlanQuotas,
} from '@/types/logos';
import { SPECIALTIES } from '@/data/specialties';
interface SuperAdminOwnerModalProps {
isOpen: boolean;
onClose: () => void;
currentClinicName?: string;
}
const STORAGE_KEY = 'logos_master_licenses_v2';
function generateLicenseKey(tier: LicenseTier): string {
const prefix = tier.toUpperCase().slice(0, 3);
const seg = () =>
Math.random().toString(36).substring(2, 6).toUpperCase();
return `LOGOS-${prefix}-${seg()}-${seg()}`;
}
export default function SuperAdminOwnerModal({
isOpen,
onClose,
currentClinicName = 'عيادة LOGOS التخصصية',
}: SuperAdminOwnerModalProps) {
const [clinicName, setClinicName] = useState(currentClinicName);
const [doctorName, setDoctorName] = useState('');
const [doctorPhone, setDoctorPhone] = useState('');
const [tier, setTier] = useState<LicenseTier>('pro_ai');
const [durationMonths, setDurationMonths] = useState(12);
const [generatedKey, setGeneratedKey] = useState('');
const [copied, setCopied] = useState(false);
const [licensesCount, setLicensesCount] = useState(0);
useEffect(() => {
if (!isOpen) return;
try {
const raw = localStorage.getItem(STORAGE_KEY);
if (raw) {
const parsed = JSON.parse(raw) as ManagedLicenseRecord[];
setLicensesCount(Array.isArray(parsed) ? parsed.length : 0);
}
} catch {
setLicensesCount(0);
}
}, [isOpen]);
if (!isOpen) return null;
const handleIssueQuickLicense = (e: React.FormEvent) => {
e.preventDefault();
const quotas = calculatePlanQuotas(tier);
const key = generateLicenseKey(tier);
const now = new Date();
const exp = new Date(now);
exp.setMonth(exp.getMonth() + durationMonths);
const record: ManagedLicenseRecord = {
id: `lic-${Date.now()}`,
licenseKey: key,
clinicName: clinicName.trim() || 'عيادة جديدة',
doctorName: doctorName.trim() || 'د. طبيب مشترك',
doctorPhone: doctorPhone.trim() || '07700000000',
tier,
status: 'active',
quotas,
usage: {
aiScribesUsed: 0,
whatsappMessagesUsed: 0,
activeStaffSeats: 1,
},
maxDevices: quotas.maxDevices,
boundDeviceIds: [],
issuedAt: now.toISOString(),
expiresAt: exp.toISOString(),
};
try {
const existingRaw = localStorage.getItem(STORAGE_KEY);
const existing: ManagedLicenseRecord[] = existingRaw
? JSON.parse(existingRaw)
: [];
const updated = [record, ...existing];
localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
setLicensesCount(updated.length);
} catch {
// ignore storage quota errors
}
setGeneratedKey(key);
setCopied(false);
};
const handleCopy = async () => {
if (!generatedKey) return;
try {
await navigator.clipboard.writeText(generatedKey);
setCopied(true);
setTimeout(() => setCopied(false), 2000);
} catch {
// ignore clipboard errors
}
};
return (
<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
<div className="w-full max-w-lg overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-clinical-lg">
{/* Header */}
<div className="flex items-center justify-between border-b border-clinic-border bg-gradient-to-l from-teal-700 to-slate-900 px-5 py-4 text-white">
<div className="flex items-center gap-2.5">
<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
<ShieldCheck className="h-5 w-5 text-teal-200" />
</div>
<div>
<h2 className="text-sm font-bold">
غرفة تحكم المالك السريعة — LOGOS Master
</h2>
<p className="text-[11px] text-teal-100/80">
{SPECIALTIES.length} اختصاص مدعوم • {licensesCount} ترخيص مسجل
</p>
</div>
</div>
<button
type="button"
onClick={onClose}
className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
>
<X className="h-4 w-4" />
</button>
</div>
{/* Body */}
<form onSubmit={handleIssueQuickLicense} className="space-y-3.5 p-5">
<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
اسم العيادة
</label>
<input
type="text"
value={clinicName}
onChange={(e) => setClinicName(e.target.value)}
required
className="logos-input w-full"
placeholder="عيادة النور التخصصية"
/>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
اسم الطبيب
</label>
<input
type="text"
value={doctorName}
onChange={(e) => setDoctorName(e.target.value)}
required
className="logos-input w-full"
placeholder="د. أحمد العلي"
/>
</div>
</div>
<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
رقم الهاتف
</label>
<input
type="text"
value={doctorPhone}
onChange={(e) => setDoctorPhone(e.target.value)}
className="logos-input w-full"
placeholder="077XXXXXXXX"
/>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
الباقة
</label>
<select
value={tier}
onChange={(e) => setTier(e.target.value as LicenseTier)}
className="logos-input w-full"
>
<option value="starter">Starter ($39/m)</option>
<option value="pro">Pro Clinic ($79/m)</option>
<option value="pro_ai">Pro AI ($119/m)</option>
<option value="enterprise">Enterprise ($199/m)</option>
</select>
</div>
<div>
<label className="mb-1 block text-xs font-bold text-clinic-ink">
المدة (أشهر)
</label>
<input
type="number"
min={1}
max={60}
value={durationMonths}
onChange={(e) =>
setDurationMonths(Math.max(1, Number(e.target.value) || 12))
}
className="logos-input w-full"
/>
</div>
</div>
{generatedKey && (
<div className="flex items-center justify-between gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3.5 py-2.5">
<div className="min-w-0">
<div className="text-[10px] font-semibold text-teal-700 dark:text-teal-300">
تم توليد مفتاح الترخيص بنجاح:
</div>
<div className="truncate font-mono text-sm font-bold text-clinic-ink">
{generatedKey}
</div>
</div>
<button
type="button"
onClick={handleCopy}
className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-teal-700"
>
{copied ? (
<>
<CheckCircle2 className="h-3.5 w-3.5" />
<span>نُسخ</span>
</>
) : (
<>
<Copy className="h-3.5 w-3.5" />
<span>نسخ</span>
</>
)}
</button>
</div>
)}
<div className="flex flex-wrap items-center justify-between gap-2 pt-2">
<Link
href="/master-control"
onClick={onClose}
className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3.5 py-2 text-xs font-bold text-clinic-ink transition hover:border-teal-600/40"
>
<ExternalLink className="h-3.5 w-3.5 text-teal-600" />
<span>فتح لوحة التحكم الكاملة</span>
</Link>
<button
type="submit"
className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
>
{generatedKey ? (
<RefreshCw className="h-3.5 w-3.5" />
) : (
<KeyRound className="h-3.5 w-3.5" />
)}
<span>إصدار مفتاح ترخيص</span>
</button>
</div>
</form>
</div>
</div>
);
}
