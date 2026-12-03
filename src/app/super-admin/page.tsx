'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, ArrowLeft } from 'lucide-react';

export default function SuperAdminRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/master-control');
  }, [router]);

  return (
    <div
      dir="rtl"
      className="flex min-h-[70vh] items-center justify-center p-4"
    >
      <div className="max-w-md space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-6 text-center shadow-clinical">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600/15 text-teal-600">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="text-base font-extrabold text-clinic-ink">
          تم توحيد لوحة إدارة التراخيص
        </h1>
        <p className="text-xs leading-relaxed text-clinic-secondary">
          جاري تحويلك تلقائياً إلى لوحة التحكم المركزية الموحدة (Master Control)...
        </p>
        <Link
          href="/master-control"
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-teal-700"
        >
          <span>الانتقال الآن</span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
