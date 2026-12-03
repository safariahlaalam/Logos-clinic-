'use client';

import React, { useEffect, useState } from 'react';
import {
  Stethoscope,
  CalendarClock,
  Box,
  Users,
  Printer,
  Wallet,
  DatabaseBackup,
  Settings,
  Sun,
  Moon,
  Languages,
  Menu,
  X,
  Palette,
} from 'lucide-react';
import {
  DEFAULT_CLINIC_SETTINGS,
  MEDICAL_THEME_PALETTE,
  MedicalThemeColorId,
  UiLanguage,
  WorkspaceSectionId,
} from '@/types/logos';
import { LogosVisualIdentity } from '@/components/ui/LogosVisualIdentity';
import { applyMedicalColorVariables } from '@/components/LogosSplashAndTheme';

const NAV_ITEMS: Array<{
  id: WorkspaceSectionId;
  labelAr: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'consultation',
    labelAr: 'الفحص والوصفة الطبية',
    labelEn: 'Consultation & Rx',
    icon: Stethoscope,
  },
  {
    id: 'queue',
    labelAr: 'الطابور والمواعيد',
    labelEn: 'Queue & Schedule',
    icon: CalendarClock,
  },
  {
    id: 'anatomy_or_pediatrics',
    labelAr: 'التشريح 3D والأطفال',
    labelEn: '3D Anatomy & Peds',
    icon: Box,
  },
  {
    id: 'patients',
    labelAr: 'سجلات المرضى EMR',
    labelEn: 'Patients EMR',
    icon: Users,
  },
  {
    id: 'print_studio',
    labelAr: 'استوديو الطباعة',
    labelEn: 'Print Studio',
    icon: Printer,
  },
  {
    id: 'finance',
    labelAr: 'الحسابات والأرباح',
    labelEn: 'Clinic Finance',
    icon: Wallet,
  },
  {
    id: 'import_legacy',
    labelAr: 'النسخ الاحتياطي',
    labelEn: 'Backup & Import',
    icon: DatabaseBackup,
  },
  {
    id: 'settings',
    labelAr: 'إعدادات العيادة',
    labelEn: 'Settings',
    icon: Settings,
  },
];

export default function ClinicShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeSection, setActiveSection] =
    useState<WorkspaceSectionId>('consultation');
  const [lang, setLang] = useState<UiLanguage>('ar');
  const [isDark, setIsDark] = useState(false);
  const [activePatientLabel, setActivePatientLabel] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [activeColorId, setActiveColorId] =
    useState<MedicalThemeColorId>('teal');
  const [clinicTitleAr, setClinicTitleAr] = useState(
    DEFAULT_CLINIC_SETTINGS.clinicNameAr || DEFAULT_CLINIC_SETTINGS.clinicName
  );
  const [clinicTitleEn, setClinicTitleEn] = useState(
    DEFAULT_CLINIC_SETTINGS.clinicNameEn || 'LOGOS Clinic'
  );

  useEffect(() => {
    const loadShellMeta = () => {
      try {
        const savedLang = localStorage.getItem(
          'logos_ui_lang'
        ) as UiLanguage | null;
        if (savedLang === 'en' || savedLang === 'ar') {
          setLang(savedLang);
          document.documentElement.dir = savedLang === 'ar' ? 'rtl' : 'ltr';
          document.documentElement.lang = savedLang;
        }
        setIsDark(localStorage.getItem('logos_theme_mode') === 'dark');

        const rawSettings = localStorage.getItem('logos_clinic_settings_v2');
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings);
          if (parsed?.clinicNameAr || parsed?.clinicName) {
            setClinicTitleAr(parsed.clinicNameAr || parsed.clinicName);
          }
          if (parsed?.clinicNameEn || parsed?.clinicName) {
            setClinicTitleEn(parsed.clinicNameEn || parsed.clinicName);
          }
          if (parsed?.themeColorId) setActiveColorId(parsed.themeColorId);
        }
      } catch {
        // تجاهل
      }
    };

    loadShellMeta();

    const onWorkspaceState = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          section?: WorkspaceSectionId;
          patientLabel?: string;
        }>
      ).detail;
      if (detail?.section) setActiveSection(detail.section);
      if (typeof detail?.patientLabel === 'string') {
        setActivePatientLabel(detail.patientLabel);
      }
    };

    window.addEventListener('logos:workspace-state', onWorkspaceState);
    window.addEventListener('logos:theme-changed', loadShellMeta);
    return () => {
      window.removeEventListener('logos:workspace-state', onWorkspaceState);
      window.removeEventListener('logos:theme-changed', loadShellMeta);
    };
  }, []);

  const handleSelectSection = (id: WorkspaceSectionId) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
    window.dispatchEvent(
      new CustomEvent('logos:navigate-section', { detail: { section: id } })
    );
  };

  const handleQuickColorSelect = (colorId: MedicalThemeColorId) => {
    setActiveColorId(colorId);
    applyMedicalColorVariables(colorId);
    try {
      localStorage.setItem('logos_theme_color', colorId);
      const rawSettings = localStorage.getItem('logos_clinic_settings_v2');
      const current = rawSettings
        ? JSON.parse(rawSettings)
        : { ...DEFAULT_CLINIC_SETTINGS };
      current.themeColorId = colorId;
      localStorage.setItem('logos_clinic_settings_v2', JSON.stringify(current));
    } catch {
      // تجاهل
    }
    window.dispatchEvent(new Event('logos:theme-changed'));
  };

  const toggleLanguage = () => {
    const next: UiLanguage = lang === 'ar' ? 'en' : 'ar';
    setLang(next);
    try {
      localStorage.setItem('logos_ui_lang', next);
    } catch {
      // ignore
    }
    document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = next;
    window.dispatchEvent(
      new CustomEvent('logos:lang-changed', { detail: { lang: next } })
    );
  };

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    try {
      localStorage.setItem('logos_theme_mode', nextDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event('logos:theme-changed'));
  };

  const isArabic = lang === 'ar';

  return (
    <div className="flex min-h-screen bg-clinic-bg text-clinic-ink">
      {/* القائمة الجانبية لسطح المكتب */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-e border-clinic-border bg-clinic-card lg:flex">
        <div className="flex items-center gap-3 border-b border-clinic-border px-5 py-4">
          <LogosVisualIdentity size={40} />
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold">
              {isArabic ? clinicTitleAr : clinicTitleEn}
            </div>
            <div className="truncate text-[10px] text-clinic-secondary" dir="ltr">
              logos clinic • From logos software
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSection(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
                  active
                    ? 'logos-btn-primary shadow-sm'
                    : 'text-clinic-secondary hover:bg-clinic-subtle hover:text-clinic-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {isArabic ? item.labelAr : item.labelEn}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* القائمة الجانبية للهواتف */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-950/60"
          />
          <div className="relative z-10 flex w-64 flex-col bg-clinic-card p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-clinic-border pb-3">
              <span className="text-sm font-extrabold">
                {isArabic ? clinicTitleAr : clinicTitleEn}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1 text-clinic-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSection(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-extrabold ${
                      active
                        ? 'logos-btn-primary'
                        : 'text-clinic-secondary hover:bg-clinic-subtle'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{isArabic ? item.labelAr : item.labelEn}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* منطقة المحتوى الرئيسية */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-clinic-border bg-clinic-card/90 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-clinic-border p-2 text-clinic-ink lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {activePatientLabel ? (
              <span className="logos-badge-soft inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold">
                <span>{isArabic ? 'المراجع الحالي:' : 'Patient:'}</span>
                <span>{activePatientLabel}</span>
              </span>
            ) : (
              <span className="text-xs font-bold text-clinic-secondary">
                {isArabic
                  ? 'جاهز لاستقبال المراجعين'
                  : 'Ready for Clinical Session'}
              </span>
            )}
          </div>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setColorPickerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-1.5 text-xs font-bold text-clinic-ink hover:opacity-85"
              title={isArabic ? 'تغيير لون الواجهة (24 لوناً)' : 'Theme Colors'}
            >
              <Palette className="logos-accent-text h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {isArabic ? 'الألوان' : 'Colors'}
              </span>
            </button>

            {colorPickerOpen && (
              <div className="absolute end-0 top-12 z-50 w-72 rounded-2xl border border-clinic-border bg-clinic-card p-3.5 shadow-2xl">
                <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-clinic-ink">
                  <span>اختر لون العيادة (24 لوناً):</span>
                  <button
                    type="button"
                    onClick={() => setColorPickerOpen(false)}
                    className="text-clinic-secondary hover:text-clinic-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {MEDICAL_THEME_PALETTE.map((c) => {
                    const selected = activeColorId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleQuickColorSelect(c.id)}
                        title={isArabic ? c.nameAr : c.nameEn}
                        style={{ backgroundColor: c.hex }}
                        className={`h-8 w-8 rounded-full transition hover:scale-110 ${
                          selected
                            ? 'ring-2 ring-clinic-ink ring-offset-2 ring-offset-clinic-card scale-110'
                            : 'opacity-90'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-1.5 text-xs font-bold text-clinic-ink hover:opacity-85"
            >
              <Languages className="logos-accent-text h-3.5 w-3.5" />
              <span>{isArabic ? 'EN' : 'عربي'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-clinic-border bg-clinic-subtle p-2 text-clinic-ink hover:opacity-85"
              title={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
