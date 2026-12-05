'use client';

import dynamic from 'next/dynamic';

const HighResAnatomy3DViewer = dynamic(
  () =>
    import('@/components/HighResAnatomy3DViewer').then(
      (mod) => mod.default || mod.HighResAnatomy3DViewer
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[560px] w-full flex-col items-center justify-center rounded-2xl border border-clinic-border bg-clinic-subtle">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-clinic-accent border-t-transparent" />
        <p className="mt-3 text-sm font-medium text-clinic-secondary">
          جاري تحميل محرك التشريح عالي الدقة...
        </p>
      </div>
    ),
  }
);

export { HighResAnatomy3DViewer, HighResAnatomy3DViewer as Anatomy3DLoader };
export default HighResAnatomy3DViewer;
