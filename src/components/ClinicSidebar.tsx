'use client';

import React, { useState } from 'react';
import {
  Users,
  Settings,
  ChevronDown,
  ChevronUp,
  Building2,
  Bot,
  Palette,
  KeyRound,
  FileText,
  Wallet,
  Box,
  Baby,
  Stethoscope,
} from 'lucide-react';

export type SidebarRouteId =
  | 'doctor_workspace'
  | 'secretary_room'
  | 'anatomical_models'
  | 'pediatric_education'
  | 'settings_clinic'
  | 'settings_ai'
  | 'settings_appearance'
  | 'settings_subscription'
  | 'settings_templates'
  | 'settings_finance';

interface ClinicSidebarProps {
  activeRoute: SidebarRouteId;
  onNavigate: (route: SidebarRouteId) => void;
  clinicName: string;
  subscriptionPlan: string;
  specialtyId: string;
  canAccessDoctorWorkspace: boolean;
}

const SETTINGS_SUBMENU: Array<{
  id: SidebarRouteId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'settings_clinic', label: 'Clinic Settings', icon: Building2 },
  { id: 'settings_ai', label: 'AI Assistant Settings', icon: Bot },
  { id: 'settings_appearance', label: 'Appearance & Branding', icon: Palette },
  { id: 'settings_subscription', label: 'Subscription & Activation', icon: KeyRound },
  { id: 'settings_templates', label: 'Templates', icon: FileText },
  { id: 'settings_finance', label: 'Financial Management', icon: Wallet },
];

export function ClinicSidebar({
  activeRoute,
  onNavigate,
  clinicName,
  subscriptionPlan,
  specialtyId,
  canAccessDoctorWorkspace,
}: ClinicSidebarProps) {
  const [settingsOpen, setSettingsOpen] = useState(
    activeRoute.startsWith('settings_')
  );

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col justify-between border-l border-clinic-border bg-clinic-card p-4">
      <div className="space-y-4 overflow-y-auto">
        {/* Clinic Name & Subscription Plan Badge (above settings submenu) */}
        <div className="rounded-2xl border border-clinic-border bg-clinic-subtle p-3">
          <div className="truncate text-sm font-black text-clinic-ink">
            {clinicName || 'LOGOS Clinic'}
          </div>
          <div className="mt-1 inline-flex items-center rounded-lg bg-clinic-accentSoft px-2 py-0.5 text-[11px] font-bold text-clinic-accent">
            Plan: {subscriptionPlan || 'Pro AI'}
          </div>
        </div>

        {/* Primary Simplified Navigation */}
        <nav className="space-y-1.5">
          {canAccessDoctorWorkspace && (
            <button
              type="button"
              onClick={() => onNavigate('doctor_workspace')}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
                activeRoute === 'doctor_workspace'
                  ? 'logos-btn-primary shadow-sm'
                  : 'text-clinic-secondary hover:bg-clinic-subtle'
              }`}
            >
              <Stethoscope className="h-4 w-4"/>
              <span>Consultation Room</span>
            </button>
          )}

          {/* 1. Secretary Room */}
          <button
            type="button"
            onClick={() => onNavigate('secretary_room')}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
              activeRoute === 'secretary_room'
                ? 'logos-btn-primary shadow-sm'
                : 'text-clinic-secondary hover:bg-clinic-subtle'
            }`}
          >
            <Users className="h-4 w-4"/>
            <span>Secretary Room</span>
          </button>

          {/* Renamed: Anatomical Models (no "3D Models" or "Children" in title) */}
          <button
            type="button"
            onClick={() => onNavigate('anatomical_models')}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
              activeRoute === 'anatomical_models'
                ? 'logos-btn-primary shadow-sm'
                : 'text-clinic-secondary hover:bg-clinic-subtle'
            }`}
          >
            <Box className="h-4 w-4"/>
            <span>Anatomical Models</span>
          </button>

          {/* Pediatrics-ONLY Educational Resources */}
          {specialtyId === 'pediatrics' && (
            <button
              type="button"
              onClick={() => onNavigate('pediatric_education')}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
                activeRoute === 'pediatric_education'
                  ? 'logos-btn-primary shadow-sm'
                  : 'text-clinic-secondary hover:bg-clinic-subtle'
              }`}
            >
              <Baby className="h-4 w-4"/>
              <span>Pediatric Educational Resources</span>
            </button>
          )}

          {/* 2. Settings (Expandable Submenu) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-extrabold transition ${
                activeRoute.startsWith('settings_')
                  ? 'bg-clinic-accentSoft text-clinic-accent'
                  : 'text-clinic-secondary hover:bg-clinic-subtle'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Settings className="h-4 w-4"/>
                <span>Settings</span>
              </span>
              {settingsOpen ? (
                <ChevronUp className="h-4 w-4"/>
              ) : (
                <ChevronDown className="h-4 w-4"/>
              )}
            </button>

            {settingsOpen && (
              <div className="mt-1.5 space-y-1 pr-3">
                {SETTINGS_SUBMENU.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
                        active
                          ? 'logos-btn-primary'
                          : 'text-clinic-secondary hover:bg-clinic-subtle'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5"/>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>
      </div>

      {/* Required Footer Branding */}
      <div className="border-t border-clinic-border pt-3 text-center leading-tight">
        <div className="text-xs font-black text-clinic-ink">LOGOS Clinic</div>
        <div className="text-[11px] font-semibold text-clinic-secondary">From LOGOS</div>
        <div className="text-[10px] font-medium text-clinic-muted">
          LOGOS Software Services
        </div>
      </div>
    </aside>
  );
}
