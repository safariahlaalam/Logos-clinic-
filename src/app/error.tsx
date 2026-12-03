'use client';

import React, { useEffect, useState } from 'react';

const WIPE_WORD = 'مسح';

function downloadBackup(): boolean {
  try {
    const dump: Record<string, string | null> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) dump[k] = localStorage.getItem(k);
    }
    const blob = new Blob(
      [JSON.stringify({ app: 'logos-clinic', exportedAt: new Date().toISOString(), data: dump }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

async function clearCachesAndWorkers() {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // ignore
  }
}

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [showWipe, setShowWipe] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [backupDone, setBackupDone] = useState(false);
  const [backupFailed, setBackupFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    console.error('Logos Clinic Client Error:', error);
  }, [error]);

  const handleBackup = () => {
    const ok = downloadBackup();
    setBackupDone(ok);
    setBackupFailed(!ok);
  };

  // Safe reset: clears only service workers + caches, KEEPS all patient data.
  const handleSoftReset = async () => {
    setBusy(true);
    await clearCachesAndWorkers();
    window.location.reload();
  };

  // Destructive reset: requires typed confirmation + a backup attempt first.
  const handleHardReset = async () => {
    if (confirmText.trim() !== WIPE_WORD) return;
    setBusy(true);
    if (!backupDone) {
      const ok = downloadBackup();
      if (!ok && !window.confirm('تعذر إنشاء نسخة احتياطية. هل تريد المتابعة بالمسح؟')) {
        setBusy(false);
        return;
      }
    }
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      // ignore
    }
    await clearCachesAndWorkers();
    window.location.reload();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${error?.message || ''}\n\n${error?.stack || ''}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#F4F7F5] p-4 text-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-rose-700">
          تفاصيل خطأ التشغيل في المتصفح:
        </h2>
        <pre
          className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-slate-900 p-3 text-left text-[11px] text-rose-200"
          dir="ltr"
        >
          {error?.message || 'Unknown client-side error'}
          {error?.stack ? `\n\n${error.stack}` : ''}
        </pre>
        <button
          type="button"
          onClick={handleCopy}
          className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700"
        >
          {copied ? 'تم النسخ ✓' : 'نسخ تفاصيل الخطأ'}
        </button>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 rounded-xl bg-[#236B58] px-4 py-2.5 text-xs font-bold text-white"
          >
            إعادة المحاولة
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSoftReset}
            className="flex-1 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 disabled:opacity-50"
          >
            مسح الكاش فقط (بدون حذف البيانات)
          </button>
        </div>

        <button
          type="button"
          onClick={handleBackup}
          className="mt-2 w-full rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs font-bold text-teal-800"
        >
          {backupDone ? 'تم تنزيل النسخة الاحتياطية ✓ (نزّلها مرة ثانية)' : 'تنزيل نسخة احتياطية من بيانات العيادة'}
        </button>
        {backupFailed && (
          <p className="mt-1 text-[11px] font-bold text-rose-600">تعذر إنشاء النسخة الاحتياطية.</p>
        )}

        {!showWipe ? (
          <button
            type="button"
            onClick={() => setShowWipe(true)}
            className="mt-2 w-full rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700"
          >
            مسح كل البيانات وإعادة التشغيل...
          </button>
        ) : (
          <div className="mt-2 rounded-xl border border-rose-300 bg-rose-50 p-3">
            <p className="text-[11px] font-bold leading-relaxed text-rose-800">
              تحذير: سيتم حذف جميع المرضى والزيارات والطابور والمصاريف والإعدادات من هذا الجهاز نهائياً.
              سيتم تنزيل نسخة احتياطية تلقائياً قبل الحذف. للمتابعة اكتب كلمة «{WIPE_WORD}».
            </p>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={WIPE_WORD}
              className="mt-2 w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-center text-xs font-bold"
            />
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowWipe(false);
                  setConfirmText('');
                }}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busy || confirmText.trim() !== WIPE_WORD}
                onClick={handleHardReset}
                className="flex-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
              >
                مسح نهائي
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
