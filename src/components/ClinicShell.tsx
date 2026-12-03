'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Stethoscope,
  Users,
  ClipboardList,
  Box,
  Printer,
  BarChart3,
  DatabaseBackup,
  Settings,
  ShieldCheck,
  PanelRightClose,
  PanelRightOpen,
  Sun,
  Moon,
  Languages,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
} from 'lucide-react';
import { UiLanguage, WorkspaceSectionId } from '@/types/logos';
import { LogosVisualIdentity } from '@/components/ui/LogosVisualIdentity';

interface SidebarNavItem {
  id: WorkspaceSectionId | 'master_control';
  labelAr: string;
  labelEn: string;
  group: 'clinical' | 'tools';
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
}

const SIDEBAR_ITEMS: SidebarNavItem[] = [
  {
    id: 'consultation',
    labelAr: 'غرفة الفحص والوصفة',
    labelEn: 'Consultation & Rx',
    group: 'clinical',
    icon: Stethoscope,
  },
  {
    id: 'queue',
    labelAr: 'طابور العيادة اليومي',
    labelEn: 'Daily Queue',
    group: 'clinical',
    icon: ClipboardList,
  },
  {
    id: 'anatomy_or_pediatrics',
    labelAr: 'التشريح 3D / جرعات الأطفال',
    labelEn: '3D Anatomy & Pediatrics',
    group: 'clinical',
    icon: Box,
  },
  {
    id: 'patients',
    labelAr: 'سجلات المرضى EMR',
    labelEn: 'Patients EMR',
    group: 'clinical',
    icon: Users,
  },
  {
    id: 'print_studio',
    labelAr: 'استوديو الطباعة والوصفات',
    labelEn: 'Print Studio',
    group: 'tools',
    icon: Printer,
  },
  {
    id: 'finance',
    labelAr: 'التحليل المالي والأرباح',
    labelEn: 'Financial Analytics',
    group: 'tools',
    icon: BarChart3,
  },
  {
    id: 'import_legacy',
    labelAr: 'استيراد البيانات السابقة',
    labelEn: 'Legacy Data Import',
    group: 'tools',
    icon: DatabaseBackup,
  },
  {
    id: 'settings',
    labelAr: 'إعدادات العيادة والهوية',
    labelEn: 'Clinic Settings',
    group: 'tools',
    icon: Settings,
  },
  {
    id: 'master_control',
    labelAr: 'لوحة تحكم المالك',
    labelEn: 'Master Control',
    group: 'tools',
    icon: ShieldCheck,
    href: '/master-control',
  },
];

interface ClinicShellProps {
  children: React.ReactNode;
}

export default function ClinicShell({ children }: ClinicShellProps) {
  const pathname = usePathname();
  const [lang, setLang] = useState<UiLanguage>('ar');
  const [isDark, setIsDark] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [currentSection, setCurrentSection] =
    useState<WorkspaceSectionId>('consultation');
  const [activePatientBadge, setActivePatientBadge] = useState<string>('');

  useEffect(() => {
    try {
      const savedLang = localStorage.getItem('logos_ui_lang') as UiLanguage | null;
      if (savedLang === 'en' || savedLang === 'ar') {
        setLang(savedLang);
      }
      setIsDark(document.documentElement.classList.contains('dark'));
    } catch {
      // ignore storage access issues
    }

    const onSectionSynced = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          section?: WorkspaceSectionId;
          patientLabel?: string;
        }>
      ).detail;
      if (detail?.section) setCurrentSection(detail.section);
      if (typeof detail?.patientLabel === 'string') {
        setActivePatientBadge(detail.patientLabel);
      }
    };

    window.addEventListener('logos:workspace-state', onSectionSynced);
    return () => window.removeEventListener('logos:workspace-state', onSectionSynced);
  }, []);

  const toggleLanguage = () => {
    const next: UiLanguage = lang === 'ar' ? 'en' : 'ar';
    setLang(next);
    try {
      localStorage.setItem('logos_ui_lang', next);
      document.documentElement.lang = next;
      document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
      window.dispatchEvent(
        new CustomEvent('logos:lang-changed', { detail: { lang: next } })
      );
    } catch {
      // ignore
    }
  };

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    try {
      localStorage.setItem('logos_theme_mode', nextDark ? 'dark' : 'light');
      document.documentElement.classList.toggle('dark', nextDark);
    } catch {
      // ignore
    }
  };

  const handleNavigate = (item: SidebarNavItem) => {
    if (item.href) {
      setMobileDrawerOpen(false);
      return;
    }
    const target = item.id as WorkspaceSectionId;
    setCurrentSection(target);
    setMobileDrawerOpen(false);
    window.dispatchEvent(
      new CustomEvent('logos:navigate-section', { detail: { section: target } })
    );
  };

  const isArabic = lang === 'ar';
  const clinicalItems = SIDEBAR_ITEMS.filter((i) => i.group === 'clinical');
  const secondaryItems = SIDEBAR_ITEMS.filter((i) => i.group === 'tools');

  if (pathname?.startsWith('/master-control') || pathname?.startsWith('/super-admin')) {
    return <div className="min-h-screen bg-clinic-canvas">{children}</div>;
  }

  const renderNavButton = (item: SidebarNavItem) => {
    const Icon = item.icon;
    const isActive = !item.href && currentSection === item.id;
    const label = isArabic ? item.labelAr : item.labelEn;

    const itemClasses = [
      'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-all',
      isActive
        ? 'bg-teal-600 text-white shadow-sm'
        : 'text-clinic-secondary hover:bg-clinic-subtle hover:text-clinic-ink',
      sidebarCollapsed ? 'justify-center px-2' : '',
    ].join(' ');

    const iconClasses = [
      'h-4 w-4 shrink-0 transition-transform',
      isActive ? 'text-white' : 'text-clinic-muted group-hover:text-teal-600',
    ].join(' ');

    const content = (
      <div className={itemClasses} title={sidebarCollapsed ? label : undefined}>
        <Icon className={iconClasses} />
        {!sidebarCollapsed && <span className="truncate">{label}</span>}
      </div>
    );

    if (item.href) {
      return (
        <Link
          key={item.id}
          href={item.href}
          onClick={() => setMobileDrawerOpen(false)}
          className="block"
        >
          {content}
        </Link>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNavigate(item)}
        className="w-full text-start"
      >
        {content}
      </button>
    );
  };

  const asideClasses = [
    'no-print fixed inset-y-0 start-0 z-50 flex flex-col border-e border-clinic-border bg-clinic-card transition-all duration-200 lg:static lg:translate-x-0',
    sidebarCollapsed ? 'w-[76px]' : 'w-64',
    mobileDrawerOpen
      ? 'translate-x-0'
      : isArabic
      ? 'translate-x-full lg:translate-x-0'
      : '-translate-x-full lg:translate-x-0',
  ].join(' ');

  const footerControlsClasses = [
    'flex items-center gap-1.5',
    sidebarCollapsed ? 'flex-col' : 'justify-between',
  ].join(' ');

  return (
    <div className="flex min-h-screen bg-clinic-canvas text-clinic-ink">
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        />
      )}

      <aside className={asideClasses}>
        {/* رأس القائمة الجانبية بالشعار الجديد والنص */}
        <div className="flex min-h-[72px] items-center justify-between border-b border-clinic-border px-3 py-2.5">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <LogosVisualIdentity
              size={40}
              className="ring-1 ring-slate-300 dark:ring-white/25"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0" dir="ltr">
                <div className="truncate font-latin text-sm font-extrabold tracking-wide text-clinic-ink">
                  logos clinic
                </div>
                <div className="truncate font-latin text-[10px] font-medium text-clinic-secondary">
                  From logos software services
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="rounded-lg p-1.5 text-clinic-secondary hover:bg-clinic-subtle lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className="hidden rounded-lg p-1.5 text-clinic-secondary transition hover:bg-clinic-subtle hover:text-clinic-ink lg:inline-flex"
            title={
              sidebarCollapsed
                ? isArabic
                  ? 'توسيع القائمة الجانبية'
                  : 'Expand Sidebar'
                : isArabic
                ? 'طي القائمة الجانبية'
                : 'Collapse Sidebar'
            }
          >
            {sidebarCollapsed ? (
              isArabic ? (
                <ChevronLeft className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )
            ) : isArabic ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-clinic-muted">
                {isArabic ? 'العمل السريري' : 'Clinical Workflow'}
              </div>
            )}
            {clinicalItems.map(renderNavButton)}
          </div>

          <div className="border-t border-clinic-border" />

          <div className="space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-clinic-muted">
                {isArabic ? 'الأدوات والإدارة' : 'Tools & Admin'}
              </div>
            )}
            {secondaryItems.map(renderNavButton)}
          </div>
        </div>

        <div className="border-t border-clinic-border p-2.5">
          <div className={footerControlsClasses}>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle/70 px-2.5 py-2 text-xs font-semibold text-clinic-secondary transition hover:border-teal-600/40 hover:text-clinic-ink"
              title={isArabic ? 'تبديل المظهر' : 'Toggle Theme'}
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-amber-500" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
              {!sidebarCollapsed && (
                <span>
                  {isDark ? (isArabic ? 'نهاري' : 'Light') : isArabic ? 'ليلي' : 'Dark'}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle/70 px-2.5 py-2 text-xs font-semibold text-clinic-secondary transition hover:border-teal-600/40 hover:text-clinic-ink"
              title={isArabic ? 'تبديل اللغة' : 'Switch Language'}
            >
              <Languages className="h-3.5 w-3.5 text-teal-600" />
              {!sidebarCollapsed && <span>{isArabic ? 'EN' : 'عربي'}</span>}
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-clinic-border bg-clinic-card/90 px-4 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="rounded-xl border border-clinic-border bg-clinic-subtle p-2 text-clinic-ink lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-clinic-ink">
                {isArabic ? 'واجهة الطبيب' : 'Doctor Workspace'}
              </span>
              {activePatientBadge && (
                <>
                  <span className="text-clinic-muted">/</span>
                  <span className="rounded-full bg-teal-600/10 px-2.5 py-0.5 font-semibold text-teal-700 dark:text-teal-300">
                    {activePatientBadge}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-clinic-secondary">
            <span className="hidden items-center gap-1.5 rounded-full border border-clinic-border bg-clinic-subtle/70 px-2.5 py-1 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {isArabic ? 'الوضع السريري المركز' : 'Focused Clinical Mode'}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-3 sm:p-5">
          {children}
        </main>
      </div>
    </div>
  );
}
