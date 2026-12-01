'use client';

import React, { useEffect } from 'react';

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Logos Clinic Client Error:', error);
  }, [error]);

  const handleHardReset = () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((r) => r.unregister());
        });
      }
    } catch {}
    window.location.reload();
  };

  return (
    <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#F4F7F5] p-4 text-slate-900">
      <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-rose-700">
          تفاصيل خطأ التشغيل في المتصفح:
        </h2>
        <pre
          className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-slate-900 p-3 text-left text-[11px] leading-relaxed text-rose-300"
          dir="ltr"
        >
          {error?.message || 'Unknown client-side error'}
          {error?.stack ? `\n\n${error.stack}` : ''}
        </pre>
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
            onClick={handleHardReset}
            className="flex-1 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700"
          >
            مسح البيانات وإعادة التشغيل
          </button>
        </div>
      </div>
    </div>
  );
}
