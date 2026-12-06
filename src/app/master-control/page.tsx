'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

interface LicenseSummary {
  tier: string;
  clinicName: string;
  maskedKey: string;
  activatedAt: string;
  expiresAt: string;
}

interface LicenseStatusResponse {
  ok: boolean;
  activated: boolean;
  status?: string;
  license?: LicenseSummary | null;
  error?: string;
}

export default function MasterControlPage() {
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [licenseKey, setLicenseKey] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function refreshStatus() {
    setLoading(true);
    try {
      const res = await fetch('/api/license', { cache: 'no-store' });
      const data = (await res.json()) as LicenseStatusResponse;
      setLicenseStatus(data);
    } catch {
      setLicenseStatus({ ok: false, activated: false, error: 'Failed to reach /api/license' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshStatus();
  }, []);

  async function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey: licenseKey.trim(),
          clinicName: clinicName.trim() || undefined,
        }),
      });
      const data = (await res.json()) as LicenseStatusResponse;
      if (!res.ok || !data.activated) {
        setFeedback(data.error || 'Activation failed.');
      } else {
        setFeedback('License activated and stored server-side.');
        setLicenseKey('');
        setLicenseStatus(data);
      }
    } catch {
      setFeedback('Network error while activating license.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeactivate() {
    setSubmitting(true);
    setFeedback(null);
    try {
      await fetch('/api/license', { method: 'DELETE' });
      setFeedback('License deactivated.');
      await refreshStatus();
    } catch {
      setFeedback('Failed to deactivate license.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0B1120] text-slate-100 p-6 md:p-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              LOGOS Clinic — Master Control
            </h1>
            <p className="text-sm text-slate-400">
              Server-side license activation and clinic control links
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link
              href="/super-admin"
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:bg-slate-800"
            >
              Super Admin
            </Link>
            <Link
              href="/"
              className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500"
            >
              Clinic Workspace
            </Link>
          </div>
        </header>

        <section className="rounded-2xl border border-slate-700 bg-slate-900/70 p-6 space-y-4">
          <h2 className="text-lg font-medium text-white">License Status</h2>
          {loading ? (
            <p className="text-sm text-slate-400">Checking server license state...</p>
          ) : licenseStatus?.activated && licenseStatus.license ? (
            <div className="space-y-2 text-sm">
              <div className="inline-flex items-center rounded-full bg-emerald-500/15 px-3 py-1 text-emerald-300">
                Active ({licenseStatus.license.tier.toUpperCase()})
              </div>
              <p className="text-slate-300">
                Clinic: <span className="font-medium text-white">{licenseStatus.license.clinicName}</span>
              </p>
              <p className="text-slate-300">
                Key: <code className="text-indigo-300">{licenseStatus.license.maskedKey}</code>
              </p>
              <p className="text-slate-400">
                Expires: {new Date(licenseStatus.license.expiresAt).toLocaleDateString()}
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={handleDeactivate}
                className="mt-2 rounded-lg border border-rose-500/40 px-3 py-1.5 text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
              >
                Deactivate License
              </button>
            </div>
          ) : (
            <p className="text-sm text-amber-300">
              {licenseStatus?.error || 'No active server license found.'}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-700 bg-slate-900/70 p-6">
          <h2 className="mb-4 text-lg font-medium text-white">Activate License</h2>
          <form onSubmit={handleActivate} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm text-slate-300" htmlFor="clinicName">
                Clinic Name
              </label>
              <input
                id="clinicName"
                type="text"
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder="LOGOS Clinic"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-300" htmlFor="licenseKey">
                License Key
              </label>
              <input
                id="licenseKey"
                type="password"
                required
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                placeholder="LOGOS-PRO-20271231-XXXXXXXXXXXX"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-4 py-2 text-sm font-medium text-white hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? 'Validating...' : 'Validate & Activate'}
            </button>
          </form>
          {feedback && <p className="mt-3 text-sm text-cyan-300">{feedback}</p>}
        </section>
      </div>
    </main>
  );
}
