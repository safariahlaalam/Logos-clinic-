export type LicenseTier = 'starter' | 'pro' | 'enterprise';

export type ManagedLicenseStatus = 'active' | 'suspended' | 'expired' | 'wiped';

export interface ManagedLicenseRecord {
  id: string;
  licenseKey: string;               // مثال: LOGOS-PRO-8F4A-92C1
  clinicName: string;
  doctorName: string;
  doctorPhone: string;              // رقم واتساب الطبيب لإرسال المفتاح والتنبيهات
  governorate?: string;             // المحافظة (بغداد، ديالى، البصرة، أربيل...)
  specialtyId?: string;
  tier: LicenseTier;
  status: ManagedLicenseStatus;
  quotas: PlanQuotas;
  usage: {
    aiScribesUsed: number;
    whatsappMessagesUsed: number;
    activeStaffSeats: number;
  };
  maxDevices: number;
  boundDeviceIds: string[];
  issuedAt: string;
  expiresAt: string;
  lastHeartbeatAt?: string;
  remoteWipeTriggeredAt?: string;
  wipeReason?: string;
  notes?: string;
}

export interface SuperAdminAuditLog {
  id: string;
  timestamp: string;
  action:
    | 'ISSUE_LICENSE'
    | 'EXTEND_LICENSE'
    | 'RESET_QUOTA'
    | 'SUSPEND_LICENSE'
    | 'ACTIVATE_LICENSE'
    | 'REMOTE_WIPE'
    | 'UNBIND_DEVICES';
  licenseKey: string;
  clinicName: string;
  details: string;
}
