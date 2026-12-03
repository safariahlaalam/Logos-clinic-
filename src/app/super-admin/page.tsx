'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  Plus,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  XCircle,
} from 'lucide-react';

// ============================================================================
// Adjustable Configuration Constants
// ============================================================================
const STORAGE_KEY = 'logos_super_admin_state_v1';
const DEFAULT_LANGUAGE: 'ar' | 'en' = 'ar';

// ============================================================================
// TypeScript Data Models
// ============================================================================
export type SubscriptionPlan = 'Basic' | 'Pro' | 'Enterprise';

export interface ClinicTenant {
  id: string;
  clinicName: string;
  doctorName: string;
  specialty: string;
  plan: SubscriptionPlan;
  isActive: boolean;
  createdAt: string;
}

export interface SystemFeatureFlags {
  enableAiScribe: boolean;
  enableAnatomy3D: boolean;
  enablePrintEngine: boolean;
}

interface SuperAdminState {
  tenants: ClinicTenant[];
  features: SystemFeatureFlags;
}

// ============================================================================
// Initial Seed Data (Used on First Load)
// ============================================================================
const INITIAL_STATE: SuperAdminState = {
  tenants: [
    {
      id: 'clinic-001',
      clinicName: 'عيادة الشفاء التخصصية',
      doctorName: 'د. أحمد المنصور',
      specialty: 'طب عام وباطنية',
      plan: 'Enterprise',
      isActive: true,
      createdAt: '2026-01-15',
    },
    {
      id: 'clinic-002',
      clinicName: 'مركز النور لطب الأسنان',
      doctorName: 'د. سارة العلي',
      specialty: 'طب وجراحة الفم والأسنان',
      plan: 'Pro',
      isActive: true,
      createdAt: '2026-02-10',
    },
  ],
  features: {
    enableAiScribe: true,
    enableAnatomy3D: true,
    enablePrintEngine: true,
  },
};

// ============================================================================
// Main Next.js App Router Page Component (No Custom Props Allowed on page.tsx)
// ============================================================================
export default function SuperAdminPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<'ar' | 'en'>(DEFAULT_LANGUAGE);
  const [state, setState] = useState<SuperAdminState>(INITIAL_STATE);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);

  // New clinic form state
  const [clinicName, setClinicName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [plan, setPlan] = useState<SubscriptionPlan>('Pro');

  const isArabic = language === 'ar';

  // 1. Load saved Super Admin state from localStorage on mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as SuperAdminState;
        if (parsed && Array.isArray(parsed.tenants) && parsed.features) {
          setState(parsed);
        }
      }
    } catch (error) {
      console.error('Failed to read Super Admin state from localStorage:', error);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // 2. Persist state changes back to localStorage
  useEffect(() => {
    if (!isLoaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error('Failed to save Super Admin state to localStorage:', error);
    }
  }, [state, isLoaded]);

  // Add a new clinic tenant
  const handleAddClinic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicName.trim() || !doctorName.trim()) return;

    const newTenant: ClinicTenant = {
      id: `clinic-${Date.now()}`,
      clinicName: clinicName.trim(),
      doctorName: doctorName.trim(),
      specialty: specialty.trim() || (isArabic ? 'عيادة تخصصية' : 'General Clinic'),
      plan,
      isActive: true,
      createdAt: new Date().toISOString().split('T')[0],
    };

    setState((prev) => ({
      ...prev,
      tenants: [newTenant, ...prev.tenants],
    }));

    setClinicName('');
    setDoctorName('');
    setSpecialty('');
    setPlan('Pro');
  };

  // Toggle clinic active/suspended status
  const toggleTenantStatus = (id: string) => {
    setState((prev) => ({
      ...prev,
      tenants: prev.tenants.map((tenant) =>
        tenant.id === id ? { ...tenant, isActive: !tenant.isActive } : tenant
      ),
    }));
  };

  // Update clinic subscription plan
  const updateTenantPlan = (id: string, nextPlan: SubscriptionPlan) => {
    setState((prev) => ({
      ...prev,
      tenants: prev.tenants.map((tenant) =>
        tenant.id === id ? { ...tenant, plan: nextPlan } : tenant
      ),
    }));
  };

  // Remove a clinic tenant
  const deleteTenant = (id: string) => {
    setState((prev) => ({
      ...prev,
      tenants: prev.tenants.filter((tenant) => tenant.id !== id),
    }));
  };

  // Toggle global platform feature flags
  const toggleFeatureFlag = (key: keyof SystemFeatureFlags) => {
    setState((prev) => ({
      ...prev,
      features: {
        ...prev.features,
        [key]: !prev.features[key],
      },
    }));
  };

  // Filter clinics by search term
  const filteredTenants = state.tenants.filter((tenant) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      tenant.clinicName.toLowerCase().includes(q) ||
      tenant.doctorName.toLowerCase().includes(q) ||
      tenant.specialty.toLowerCase().includes(q)
    );
  });

  const activeCount = state.tenants.filter((t) => t.isActive).length;

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 py-3.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold sm:text-lg">
                {isArabic
                  ? 'لوحة تحكم المالك (Super Admin)'
                  : 'Super Admin Control Panel'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isArabic
                  ? 'إدارة العيادات، الاشتراكات، وميزات النظام'
                  : 'Manage clinics, subscriptions, and global system modules'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={() => setLanguage((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Globe className="h-3.5 w-3.5 text-teal-600" />
              <span>{isArabic ? 'English' : 'العربية'}</span>
            </button>

            {/* Return to Main Clinic Workspace */}
            <button
              type="button"
              onClick={() => router.push('/')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700"
            >
              {isArabic ? (
                <>
                  <span>العودة للعيادة</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>Back to Clinic</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8">
        {/* KPI Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs font-semibold text-slate-500">
              {isArabic ? 'إجمالي العيادات المسجلة' : 'Total Registered Clinics'}
            </span>
            <p className="mt-1 text-2xl font-extrabold text-teal-600">
              {state.tenants.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs font-semibold text-slate-500">
              {isArabic ? 'العيادات النشطة' : 'Active Clinics'}
            </span>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600">
              {activeCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs font-semibold text-slate-500">
              {isArabic ? 'العيادات الموقوفة' : 'Suspended Clinics'}
            </span>
            <p className="mt-1 text-2xl font-extrabold text-amber-600">
              {state.tenants.length - activeCount}
            </p>
          </div>
        </section>

        {/* Global Feature Flags */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-teal-600" />
            <h2 className="text-sm font-extrabold">
              {isArabic
                ? 'إعدادات وحدات النظام العامة'
                : 'Global System Module Controls'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(
              [
                {
                  key: 'enableAiScribe',
                  labelAr: 'المساعد الطبي الذكي (AI Scribe)',
                  labelEn: 'AI Clinical Scribe',
                },
                {
                  key: 'enableAnatomy3D',
                  labelAr: 'استوديو التشريح ثلاثي الأبعاد',
                  labelEn: '3D Anatomy Studio',
                },
                {
                  key: 'enablePrintEngine',
                  labelAr: 'محرك طباعة الوصفات A5 / A4',
                  labelEn: 'A5 / A4 Prescription Print Engine',
                },
              ] as const
            ).map((item) => {
              const enabled = state.features[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleFeatureFlag(item.key)}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 text-start text-xs font-bold transition ${
                    enabled
                      ? 'border-teal-600/40 bg-teal-50/70 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200'
                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950'
                  }`}
                >
                  <span>{isArabic ? item.labelAr : item.labelEn}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      enabled
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-300 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {enabled
                      ? isArabic
                        ? 'مفعّل'
                        : 'ON'
                      : isArabic
                      ? 'معطّل'
                      : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Add New Clinic Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-600" />
            <h2 className="text-sm font-extrabold">
              {isArabic ? 'إضافة عيادة جديدة' : 'Register New Clinic'}
            </h2>
          </div>

          <form
            onSubmit={handleAddClinic}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              type="text"
              required
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              placeholder={isArabic ? 'اسم العيادة' : 'Clinic Name'}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              required
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              placeholder={isArabic ? 'اسم الطبيب المسؤول' : 'Lead Doctor Name'}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder={isArabic ? 'التخصص الطبي' : 'Medical Specialty'}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={plan}
              onChange={(e) => setPlan(e.target.value as SubscriptionPlan)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="Basic">Basic Plan</option>
              <option value="Pro">Pro Plan</option>
              <option value="Enterprise">Enterprise Plan</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              <span>{isArabic ? 'إضافة العيادة' : 'Add Clinic'}</span>
            </button>
          </form>
        </section>

        {/* Clinics Directory Table */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold">
              {isArabic ? 'قائمة العيادات المشتركة' : 'Subscribed Clinics'}
            </h2>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-2.5 start-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isArabic ? 'بحث بالاسم أو التخصص...' : 'Search clinics...'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pe-3 ps-8 text-xs outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2.5 pe-3 font-bold">
                    {isArabic ? 'العيادة' : 'Clinic'}
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    {isArabic ? 'الطبيب' : 'Doctor'}
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    {isArabic ? 'التخصص' : 'Specialty'}
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    {isArabic ? 'الباقة' : 'Plan'}
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    {isArabic ? 'الحالة' : 'Status'}
                  </th>
                  <th className="py-2.5 ps-3 text-end font-bold">
                    {isArabic ? 'إجراءات' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTenants.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-slate-400"
                    >
                      {isArabic
                        ? 'لا توجد عيادات مطابقة لبحثك.'
                        : 'No matching clinics found.'}
                    </td>
                  </tr>
                ) : (
                  filteredTenants.map((tenant) => (
                    <tr key={tenant.id}>
                      <td className="py-3 pe-3 font-bold text-slate-900 dark:text-slate-100">
                        {tenant.clinicName}
                      </td>
                      <td className="px-3 py-3">{tenant.doctorName}</td>
                      <td className="px-3 py-3 text-slate-500">
                        {tenant.specialty}
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={tenant.plan}
                          onChange={(e) =>
                            updateTenantPlan(
                              tenant.id,
                              e.target.value as SubscriptionPlan
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="Basic">Basic</option>
                          <option value="Pro">Pro</option>
                          <option value="Enterprise">Enterprise</option>
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => toggleTenantStatus(tenant.id)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            tenant.isActive
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {tenant.isActive ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              <span>{isArabic ? 'نشط' : 'Active'}</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3 w-3" />
                              <span>{isArabic ? 'موقوف' : 'Suspended'}</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-3 ps-3 text-end">
                        <button
                          type="button"
                          onClick={() => deleteTenant(tenant.id)}
                          className="rounded-lg p-1.5 text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          title={isArabic ? 'حذف العيادة' : 'Delete Clinic'}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
