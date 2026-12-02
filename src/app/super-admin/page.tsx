'use client';

import React, { useState } from 'react';
import {
  ShieldAlert,
  KeyRound,
  Plus,
  RefreshCw,
  Ban,
  CheckCircle2,
  CalendarPlus,
  Smartphone,
  Flame,
  X,
} from 'lucide-react';
import {
  LicenseTier,
  ManagedLicenseRecord,
  SuperAdminAuditLog,
} from '@/types/logos';

interface SuperAdminOwnerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SuperAdminOwnerModal({
  isOpen,
  onClose,
}: SuperAdminOwnerModalProps) {
  const [ownerKey, setOwnerKey] = useState('LOGOS-OWNER-2026');
  const [authenticated, setAuthenticated] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  const [licenses, setLicenses] = useState<ManagedLicenseRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<SuperAdminAuditLog[]>([]);

  // Issue new license form
  const [clinicName, setClinicName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [doctorPhone, setDoctorPhone] = useState('');
  const [governorate, setGovernorate] = useState('بغداد');
  const [tier, setTier] = useState<LicenseTier>('pro_ai');
  const [durationDays, setDurationDays] = useState(365);

  if (!isOpen) return null;

  const fetchDashboard = async (keyToUse: string) => {
    setLoading(true);
    setAuthError('');
    try {
      const res = await fetch(
        `/api/super-admin?ownerKey=${encodeURIComponent(keyToUse)}`
      );
      if (!res.ok) {
        setAuthError('مفتاح المالك غير صحيح (الافتراضي للتجربة: LOGOS-OWNER-2026)');
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      setLicenses(data.licenses || []);
      setAuditLogs(data.auditLogs || []);
      setAuthenticated(true);
    } catch {
      setAuthError('تعذر الاتصال بخادم الإدارة المركزي.');
    } finally {
      setLoading(false);
    }
  };

  const handleIssueLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicName.trim() || !doctorName.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/super-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-owner-key': ownerKey,
        },
        body: JSON.stringify({
          action: 'issue',
          clinicName,
          doctorName,
          doctorPhone,
          governorate,
          tier,
          durationDays,
        }),
      });
      if (res.ok) {
        setClinicName('');
        setDoctorName('');
        setDoctorPhone('');
        await fetchDashboard(ownerKey);
      }
    } finally {
      setLoading(false);
    }
  };

  const sendAdminCommand = async (
    licenseKey: string,
    command:
      | 'suspend'
      | 'activate'
      | 'extend'
      | 'reset-quota'
      | 'remote-wipe'
      | 'unbind-devices',
    extraDays?: number
  ) => {
    setLoading(true);
    try {
      await fetch('/api/super-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-owner-key': ownerKey,
        },
        body: JSON.stringify({
          action: 'command',
          licenseKey,
          command,
          extraDays,
        }),
      });
      await fetchDashboard(ownerKey);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                غرفة التحكم المركزية للمالك — LOGOS Super Admin
              </h3>
              <p className="text-xs text-slate-400">
                إصدار مفاتيح التفعيل، مراقبة استهلاك العيادات، تمديد الاشتراكات، والمسح الأمني عن بُعد
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {!authenticated ? (
            <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-6">
              <div className="flex items-center gap-2 text-amber-400">
                <KeyRound className="h-5 w-5" />
                <h4 className="text-sm font-bold">تسجيل دخول المالك</h4>
              </div>
              <input
                type="password"
                value={ownerKey}
                onChange={(e) => setOwnerKey(e.target.value)}
                placeholder="أدخل مفتاح المالك السري..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-amber-500"
              />
              {authError && (
                <p className="text-xs font-semibold text-rose-400">{authError}</p>
              )}
              <button
                onClick={() => fetchDashboard(ownerKey)}
                disabled={loading}
                className="w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 transition hover:bg-amber-400"
              >
                {loading ? 'جارٍ التحقق...' : 'دخول إلى غرفة التحكم'}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Issue New License */}
              <form
                onSubmit={handleIssueLicense}
                className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-800 bg-slate-950 p-4 sm:grid-cols-6"
              >
                <input
                  type="text"
                  required
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  placeholder="اسم العيادة..."
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  placeholder="اسم الطبيب..."
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={doctorPhone}
                  onChange={(e) => setDoctorPhone(e.target.value)}
                  placeholder="هاتف واتساب (077...)"
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as LicenseTier)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="starter">Starter ($39/mo)</option>
                  <option value="pro">Pro Clinic ($79/mo)</option>
                  <option value="pro_ai">Pro AI Clinical ($119/mo)</option>
                  <option value="enterprise">Enterprise ($199/mo)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={1825}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>إصدار مفتاح</span>
                </button>
              </form>

              {/* Licenses Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-slate-800 bg-slate-900/80 text-slate-400">
                    <tr>
                      <th className="px-4 py-3 text-start">مفتاح الترخيص</th>
                      <th className="px-4 py-3 text-start">العيادة والطبيب</th>
                      <th className="px-4 py-3 text-start">الباقة والحالة</th>
                      <th className="px-4 py-3 text-start">الاستهلاك والأجهزة</th>
                      <th className="px-4 py-3 text-start">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {licenses.map((lic) => (
                      <tr key={lic.id} className="hover:bg-slate-900/50">
                        <td className="px-4 py-3 font-mono font-bold text-teal-400">
                          {lic.licenseKey}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-white">{lic.clinicName}</div>
                          <div className="text-slate-400">
                            {lic.doctorName} • {lic.governorate}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] uppercase text-amber-300">
                            {lic.tier}
                          </span>
                          <span
                            className={`ms-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              lic.status === 'active'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : lic.status === 'wiped'
                                ? 'bg-rose-600/30 text-rose-200'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {lic.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          <div>
                            AI: {lic.usage.aiScribesUsed}/{lic.quotas.monthlyAiScribes} |
                            WA: {lic.usage.whatsappMessagesUsed}/
                            {lic.quotas.monthlyWhatsAppMessages}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            الأجهزة: {lic.boundDeviceIds.length}/{lic.maxDevices} • ينتهي:{' '}
                            {lic.expiresAt.split('T')[0]}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {lic.status === 'active' ? (
                              <button
                                onClick={() =>
                                  sendAdminCommand(lic.licenseKey, 'suspend')
                                }
                                title="إيقاف مؤقت"
                                className="rounded-lg bg-amber-500/20 p-1.5 text-amber-300 hover:bg-amber-500/30"
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <button
                                onClick={() =>
                                  sendAdminCommand(lic.licenseKey, 'activate')
                                }
                                title="تفعيل"
                                className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() =>
                                sendAdminCommand(lic.licenseKey, 'extend', 30)
                              }
                              title="تمديد 30 يوم"
                              className="rounded-lg bg-sky-500/20 p-1.5 text-sky-300 hover:bg-sky-500/30"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                sendAdminCommand(lic.licenseKey, 'reset-quota')
                              }
                              title="تصفير الحصة"
                              className="rounded-lg bg-teal-500/20 p-1.5 text-teal-300 hover:bg-teal-500/30"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                sendAdminCommand(lic.licenseKey, 'unbind-devices')
                              }
                              title="فك ارتباط الأجهزة"
                              className="rounded-lg bg-purple-500/20 p-1.5 text-purple-300 hover:bg-purple-500/30"
                            >
                              <Smartphone className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                sendAdminCommand(lic.licenseKey, 'remote-wipe')
                              }
                              title="مسح أمني عن بُعد"
                              className="rounded-lg bg-rose-600/25 p-1.5 text-rose-300 hover:bg-rose-600/40"
                            >
                              <Flame className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Recent Audit Logs */}
              {auditLogs.length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
                  <h4 className="mb-2 text-xs font-bold text-slate-300">
                    سجل عمليات الإدارة المركزية
                  </h4>
                  <div className="space-y-1.5 text-[11px] text-slate-400">
                    {auditLogs.slice(0, 8).map((log) => (
                      <div key={log.id} className="flex justify-between">
                        <span>
                          <strong className="text-amber-400">[{log.action}]</strong>{' '}
                          {log.clinicName} ({log.licenseKey}) — {log.details}
                        </span>
                        <span className="font-mono">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
