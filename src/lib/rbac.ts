import { PlatformRole, RoomMode } from '@/types/clinic-platform';

export interface ClinicAccessPolicy {
  secretaryCanAccessDoctorWorkspace: boolean;
  secretaryCanPostponeAppointments: boolean;
  secretaryCanSendWhatsApp: boolean;
  /** Kept for stored policies; finances are never shown to reception. */
  secretaryCanViewFinances: boolean;
}

export const DEFAULT_ACCESS_POLICY: ClinicAccessPolicy = {
  secretaryCanAccessDoctorWorkspace: false,
  secretaryCanPostponeAppointments: true,
  secretaryCanSendWhatsApp: true,
  secretaryCanViewFinances: false,
};

export type ClinicPermissionAction =
  | 'access_doctor_room'
  | 'access_reception_room'
  | 'read_clinical_records'
  | 'write_clinical_records'
  | 'prescribe_medication'
  | 'manage_patients'
  | 'manage_appointments'
  | 'postpone_appointments'
  | 'manage_whatsapp'
  | 'view_finances'
  | 'manage_finances'
  | 'manage_recall'
  | 'manage_personal_calendar'
  | 'manage_users_permissions';

/**
 * Deterministic permission evaluator used by both Next.js API Route Handlers
 * and React UI guards so access control never relies solely on hiding UI elements.
 */
export function hasClinicPermission(
  role: PlatformRole,
  action: ClinicPermissionAction,
  policy: ClinicAccessPolicy = DEFAULT_ACCESS_POLICY
): boolean {
  if (role === 'admin') {
    // Clinic Administrator manages users, permissions, finances, reception, and settings;
    // cannot independently prescribe medications without doctor role.
    return action !== 'prescribe_medication';
  }

  if (role === 'doctor') {
    // Doctor has full clinical access AND can enter Reception Room whenever needed.
    return true;
  }

  // Secretary / Receptionist
  switch (action) {
    case 'access_reception_room':
    case 'manage_patients':
    case 'manage_appointments':
      return true;
    case 'access_doctor_room':
    case 'read_clinical_records':
      return Boolean(policy.secretaryCanAccessDoctorWorkspace);
    case 'postpone_appointments':
      return Boolean(policy.secretaryCanPostponeAppointments);
    case 'manage_whatsapp':
      return Boolean(policy.secretaryCanSendWhatsApp);
    // Profit, revenue, forecasts and financial reports are owner/doctor only,
    // whatever an older stored policy says. Reception keeps invoices,
    // payments and stock through manage_appointments.
    case 'view_finances':
    // Patient recall (lists, campaigns, follow-up calls) is the doctor's and
    // the owner's; reception keeps the appointment book.
    case 'manage_recall':
    // A doctor's own calendar is private to them.
    case 'manage_personal_calendar':
    case 'write_clinical_records':
    case 'prescribe_medication':
    case 'manage_finances':
    case 'manage_users_permissions':
    default:
      return false;
  }
}

export function canSwitchToRoom(
  role: PlatformRole,
  targetRoom: RoomMode,
  policy: ClinicAccessPolicy = DEFAULT_ACCESS_POLICY
): boolean {
  if (targetRoom === 'reception') {
    return hasClinicPermission(role, 'access_reception_room', policy);
  }
  return hasClinicPermission(role, 'access_doctor_room', policy);
}
