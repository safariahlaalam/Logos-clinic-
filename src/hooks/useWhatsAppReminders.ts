'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  PatientGroupTag,
  PatientWhatsAppPreference,
  SchedulableAppointment,
  TemplateLang,
  WhatsAppClinicConfig,
  WhatsAppDeliveryRecord,
  WhatsAppEventTrigger,
  WhatsAppMessageTemplate,
  WhatsAppReminderRule,
  WhatsAppScheduleRunLog,
} from '@/lib/whatsapp-reminder-engine';

export interface WhatsAppDiagnostics {
  cloudApiReady: boolean;
  tokenConfigured: boolean;
  phoneNumberIdConfigured: boolean;
  verifyTokenConfigured: boolean;
  apiVersion: string;
  missingEnv: string[];
}

export interface WhatsAppReminderState {
  loading: boolean;
  busy: boolean;
  canConfigure: boolean;
  diagnostics: WhatsAppDiagnostics | null;
  config: WhatsAppClinicConfig | null;
  rules: WhatsAppReminderRule[];
  templates: WhatsAppMessageTemplate[];
  preferences: PatientWhatsAppPreference[];
  deliveries: WhatsAppDeliveryRecord[];
  scheduleLogs: WhatsAppScheduleRunLog[];
  lastError: string | null;
}

export function useWhatsAppReminders(
  liveAppointments: SchedulableAppointment[] = [],
  enableAutoPolling = false
) {
  const [state, setState] = useState<WhatsAppReminderState>({
    loading: true,
    busy: false,
    canConfigure: true,
    diagnostics: null,
    config: null,
    rules: [],
    templates: [],
    preferences: [],
    deliveries: [],
    scheduleLogs: [],
    lastError: null,
  });

  const applySnapshot = useCallback(
    (payload: {
      canConfigure?: boolean;
      diagnostics?: WhatsAppDiagnostics;
      config?: WhatsAppClinicConfig;
      rules?: WhatsAppReminderRule[];
      templates?: WhatsAppMessageTemplate[];
      preferences?: PatientWhatsAppPreference[];
      deliveries?: WhatsAppDeliveryRecord[];
      scheduleLogs?: WhatsAppScheduleRunLog[];
    }) => {
      setState((prev) => ({
        ...prev,
        loading: false,
        canConfigure:
          payload.canConfigure !== undefined
            ? payload.canConfigure
            : prev.canConfigure,
        diagnostics: payload.diagnostics ?? prev.diagnostics,
        config: payload.config ?? prev.config,
        rules: payload.rules ?? prev.rules,
        templates: payload.templates ?? prev.templates,
        preferences: payload.preferences ?? prev.preferences,
        deliveries: payload.deliveries ?? prev.deliveries,
        scheduleLogs: payload.scheduleLogs ?? prev.scheduleLogs,
        lastError: null,
      }));
    },
    []
  );

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/whatsapp-reminders', { cache: 'no-store' });
      const data = await res.json();
      if (data?.ok) {
        applySnapshot(data);
      } else {
        setState((p) => ({
          ...p,
          loading: false,
          lastError: data?.error || 'Failed to load WhatsApp reminder center',
        }));
      }
    } catch (err) {
      setState((p) => ({
        ...p,
        loading: false,
        lastError: err instanceof Error ? err.message : 'Network error',
      }));
    }
  }, [applySnapshot]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const mutate = useCallback(
    async (body: Record<string, unknown>) => {
      setState((p) => ({ ...p, busy: true, lastError: null }));
      try {
        const res = await fetch('/api/whatsapp-reminders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (data?.snapshot) {
          applySnapshot(data.snapshot);
        }
        if (!data?.ok) {
          setState((p) => ({
            ...p,
            busy: false,
            lastError: data?.error || 'Action failed',
          }));
          return data;
        }
        setState((p) => ({ ...p, busy: false }));
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Network error';
        setState((p) => ({ ...p, busy: false, lastError: message }));
        return { ok: false, error: message };
      }
    },
    [applySnapshot]
  );

  const runSchedulerSweep = useCallback(
    async (triggeredBy: 'auto_scheduler' | 'manual_sweep' = 'manual_sweep') => {
      return mutate({
        action: 'run_scheduler_sweep',
        triggeredBy,
        appointments: liveAppointments.length > 0 ? liveAppointments : undefined,
      });
    },
    [mutate, liveAppointments]
  );

  // Automatic background scheduler loop when enabled by clinic settings
  useEffect(() => {
    if (!enableAutoPolling || !state.config?.autoSchedulerEnabled) return;
    const intervalMs = Math.max(
      30_000,
      (state.config.schedulerIntervalSeconds || 60) * 1000
    );
    const id = window.setInterval(() => {
      runSchedulerSweep('auto_scheduler');
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [
    enableAutoPolling,
    state.config?.autoSchedulerEnabled,
    state.config?.schedulerIntervalSeconds,
    runSchedulerSweep,
  ]);

  const notifyAppointmentChange = useCallback(
    async (params: {
      appointmentId?: string;
      patientId?: string;
      patientName: string;
      patientPhone: string;
      appointmentDate: string;
      appointmentTime: string;
      trigger: WhatsAppEventTrigger;
      reason?: string;
      customMessage?: string;
      language?: TemplateLang;
    }) => {
      return mutate({
        action: 'notify_event',
        ...params,
      });
    },
    [mutate]
  );

  const updatePatientConsent = useCallback(
    async (params: {
      patientId?: string;
      patientName: string;
      phone: string;
      consentOptIn: boolean;
      preferredLanguage?: TemplateLang;
      groups?: PatientGroupTag[];
    }) => {
      return mutate({
        action: 'update_patient_consent',
        ...params,
      });
    },
    [mutate]
  );

  return {
    ...state,
    refresh,
    mutate,
    runSchedulerSweep,
    notifyAppointmentChange,
    updatePatientConsent,
  };
}
