// ============================================================================
// LOGOS Clinic — Core Domain Types & Clinical Architecture Contracts
// Upgraded (Phase 1–16 + Mandatory Clinical Intelligence) — 100% Backwards Compatible
// ============================================================================

export type UiLanguage = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface BilingualText {
  ar: string;
  en: string;
}

export type WorkspaceSectionId =
  | 'queue'
  | 'consultation'
  | 'patients'
  | 'anatomy_or_pediatrics'
  | 'print_studio'
  | 'finance'
  | 'import_legacy'
  | 'settings';

export type SubscriptionPlanId = 'starter' | 'pro' | 'pro_ai' | 'enterprise';

export interface PlanQuotaConfig {
  id: SubscriptionPlanId;
  nameAr: string;
  nameEn: string;
  monthlyPriceUsd: number;
  maxDoctors: number;
  maxDailyBookings: number;
  aiScribeMonthlyLimit: number;
  whatsappAutoEnabled: boolean;
  anatomy3DEnabled: boolean;
  financeAnalyticsEnabled: boolean;
  customBrandingEnabled: boolean;
}

export type SpecialtyId =
  | 'dentistry'
  | 'dermatology'
  | 'plastic_surgery'
  | 'cardiology'
  | 'ophthalmology'
  | 'neurology'
  | 'neurosurgery'
  | 'general_surgery'
  | 'orthopedics'
  | 'pediatrics'
  | 'internal_medicine'
  | 'obgyn'
  | 'ent'
  | 'urology'
  | 'gastroenterology'
  | 'pulmonology'
  | 'endocrinology'
  | 'psychiatry';

// ============================================================================
// 0. RBAC, Roles, Navigation & Licensing Contracts (Phases 3, 9, 10)
// ============================================================================

export type UserRole = 'doctor' | 'receptionist' | 'clinic_admin';

export type WorkspaceEnvironment = 'doctor' | 'reception';

export type ClinicalConsultationSectionId =
  | 'history'
  | 'examination'
  | 'investigations'
  | 'medications'
  | 'procedures';

export type SecondaryNavDestinationId =
  | 'today_registry'
  | 'patient_archive'
  | 'import_center'
  | 'clinic_settings'
  | 'general_settings'
  | 'clinic_profile'
  | 'staff_permissions'
  | 'subscription_account'
  | 'financial_reports'
  | 'audit_logs'
  | 'integrations'
  | 'specialty_config'
  | 'print_templates'
  | 'help_support';

export type PermissionKey =
  | 'queue:view'
  | 'queue:manage'
  | 'patients:register'
  | 'patients:view_demographics'
  | 'patients:view_clinical_records'
  | 'consultation:read'
  | 'consultation:write'
  | 'prescriptions:write'
  | 'procedures:write'
  | 'investigations:order'
  | 'copilot:access'
  | 'referrals:create'
  | 'print:clinical_documents'
  | 'billing:view_basic'
  | 'finance:view_reports'
  | 'import:execute'
  | 'settings:manage'
  | 'staff:manage'
  | 'audit:view';

export interface ClinicStaffMember {
  id: string;
  fullName: string;
  role: UserRole;
  specialtyId?: SpecialtyId;
  subSpecialty?: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  invitationCode?: string;
  invitedAt?: string;
  joinedAt?: string;
}

export interface UserSessionContext {
  userId: string;
  clinicId: string;
  displayName: string;
  role: UserRole;
  activeEnvironment: WorkspaceEnvironment;
  specialtyId?: SpecialtyId;
  permissions: PermissionKey[];
  sessionStartedAt: string;
}

export interface LicenseActivationRecord {
  licenseId: string;
  clinicId: string;
  planId: SubscriptionPlanId;
  status: 'active' | 'expired' | 'revoked' | 'trial' | 'mock_dev';
  issuedAt: string;
  expiresAt: string;
  maxAuthorizedUsers: number;
  activeDevicesCount?: number;
  signatureVerifiedServerSide: boolean;
  isMockCredential: boolean;
  credentialFingerprint: string;
  renewalUrl?: string;
}

// ============================================================================
// 1. Print Document & Prescription Designer Settings (Phase 11)
// ============================================================================

export type PrintTemplateStyle =
  | 'executive_teal'
  | 'modern_minimal'
  | 'classic_medical'
  | 'royal_slate';

export type PrintPaperSize = 'A5' | 'A4';

export type PrintMarginPreset = 'compact' | 'standard' | 'spacious';

export interface PrintDocumentDesignConfig {
  templateStyle: PrintTemplateStyle;
  primaryColor: string;
  accentColor: string;
  arabicFont: 'IBM Plex Sans Arabic' | 'Cairo' | 'Tajawal';
  englishFont: 'Inter' | 'Plus Jakarta Sans' | 'Georgia';
  prescriptionPaperSize: PrintPaperSize;
  reportPaperSize: PrintPaperSize;
  headerLayout: 'split_bilingual' | 'centered_emblem' | 'minimal_bar';
  showLogo: boolean;
  showWatermark: boolean;
  watermarkOpacity?: number;
  showDoctorSignature: boolean;
  showDoctorStamp: boolean;
  showQrCode: boolean;
  showPatientBarcode?: boolean;
  showClinicalSafetyBar?: boolean;
  includeAnatomySnapshotOnReport?: boolean;
  bilingualHeaders?: boolean;
  marginPreset?: PrintMarginPreset;
  qrCodeValue?: string;
  qrCodeLabel?: string;
  footerAddressLine?: string;
  footerPhoneLine?: string;
  footerDisclaimerAr?: string;
  footerDisclaimerEn?: string;
  clinicLogoAssetId?: string;
  doctorSignatureAssetId?: string;
  doctorStampAssetId?: string;
  clinicLogoDataUrl?: string;
  doctorSignatureDataUrl?: string;
  doctorStampDataUrl?: string;
}

// ============================================================================
// 2. Clinic Settings & Onboarding
// ============================================================================

export interface ClinicSettings {
  clinicName: string;
  clinicNameEn?: string;
  doctorName: string;
  doctorNameEn?: string;
  doctorTitle: string;
  doctorTitleEn?: string;
  specialtyId: SpecialtyId;
  subSpecialty?: string;
  licenseNumber?: string;
  phone: string;
  whatsappPhone?: string;
  address: string;
  city: string;
  currency: 'IQD' | 'USD';
  consultationFee: number;
  autoAttach3DToReport: boolean;
  showHeaderOnPrint: boolean;
  whatsappBookingEnabled: boolean;
  workingDays: number[];
  shiftStart: string;
  shiftEnd: string;
  slotDurationMinutes: number;
  language?: UiLanguage;
  themeMode?: ThemeMode;
  reducedMotion?: boolean;
  keyboardShortcutsEnabled?: boolean;
  copilotEnabled?: boolean;
  copilotAutoSuggest?: boolean;
  copilotSeverityThreshold?: CopilotAlertSeverity;
  enablePediatricVisualEducation?: boolean;
  defaultPrintMode?: PrintDocumentMode;
  printDesign?: PrintDocumentDesignConfig;
  clinicId?: string;
  receptionInviteCode?: string;
  staffMembers?: ClinicStaffMember[];
  licenseRecord?: LicenseActivationRecord;
}

// ============================================================================
// 3. 3D Anatomy & Dental Jaw Models (Phase 6 — Anatomical Visualization Studio)
// ============================================================================

export type Anatomy3DModelType =
  | 'dental_jaw'
  | 'facial_anatomy'
  | 'cardiac_heart'
  | 'ocular_eye'
  | 'neuro_brain_spine'
  | 'surgical_visceral'
  | 'orthopedic_msk'
  | 'ent_airway'
  | 'urology_renal'
  | 'obgyn_pelvic'
  | 'none';

export type AnatomicalStructureCategory =
  | 'artery'
  | 'vein'
  | 'nerve'
  | 'muscle'
  | 'bone'
  | 'chamber'
  | 'valve'
  | 'lobe'
  | 'organ_part'
  | 'tooth'
  | 'ligament';

export interface AnatomicalStructureInfo {
  id: string;
  meshName?: string;
  nameAr: string;
  nameEn: string;
  category: AnatomicalStructureCategory;
  descriptionAr: string;
  descriptionEn: string;
  clinicalRelevanceAr: string;
  clinicalRelevanceEn: string;
  layerKey?: string;
}

export interface AnatomyAssetManifestEntry {
  modelType: Anatomy3DModelType;
  titleAr: string;
  titleEn: string;
  glbAssetUrl?: string;
  compression?: 'draco' | 'meshopt' | 'none';
  sourceAttribution: string;
  licenseName: string;
  assetStatus: 'external_glb_configured' | 'requires_licensed_glb_asset' | 'fallback_2d_only';
  disclaimerAr: string;
  disclaimerEn: string;
  availableViews: ('anterior' | 'posterior' | 'lateral_left' | 'lateral_right' | 'sectional')[];
  structures: AnatomicalStructureInfo[];
}

export type DentalToothCondition =
  | 'healthy'
  | 'caries'
  | 'filled'
  | 'crown'
  | 'rct'
  | 'implant'
  | 'missing'
  | 'extraction_planned'
  | 'fracture';

export interface DentalToothRecord {
  fdiNumber: string;
  condition: DentalToothCondition;
  surfaces?: ('M' | 'O' | 'D' | 'B' | 'L' | 'I')[];
  note?: string;
  updatedAt?: string;
}

export interface AnatomicalPinMark {
  id: string;
  modelType: Anatomy3DModelType;
  structureId: string;
  structureNameAr: string;
  structureNameEn: string;
  category: AnatomicalStructureCategory;
  position: [number, number, number];
  severity?: 'normal' | 'finding' | 'lesion' | 'target';
  note?: string;
  color: string;
  createdAt: string;
}

export interface AnatomySnapshot {
  id: string;
  modelType: Anatomy3DModelType;
  imageDataUrl: string;
  mediaAssetId?: string;
  pins: AnatomicalPinMark[];
  layerVisibility?: Record<string, boolean>;
  viewPreset?: string;
  caption?: string;
  isEducationalModelOnly?: boolean;
  createdAt: string;
}

// ============================================================================
// 4. Specialty Procedures, Lasers, Injections & Before/After Gallery (Phase 4.7)
// ============================================================================

export type AestheticProcedureCategory =
  | 'laser'
  | 'injection'
  | 'surgical_aesthetic'
  | 'dental_procedure'
  | 'skin_therapy'
  | 'general_procedure';

export type ProcedureStatus = 'planned' | 'performed' | 'cancelled';

export type ProcedureLaterality =
  | 'left'
  | 'right'
  | 'bilateral'
  | 'midline'
  | 'not_applicable';

export type ProcedureConsentStatus =
  | 'obtained'
  | 'pending'
  | 'waived'
  | 'not_required';

export type ProcedureConditionalFieldKey =
  | 'anatomicalSite'
  | 'laterality'
  | 'technique'
  | 'anesthesia'
  | 'deviceOrMaterial'
  | 'parameters'
  | 'findings'
  | 'complications'
  | 'consentStatus'
  | 'sessionTracker'
  | 'followUpInstructions';

export interface SpecialtyProcedureCatalogItem {
  id: string;
  specialtyId: SpecialtyId;
  subSpecialtyTag?: string;
  nameAr: string;
  nameEn: string;
  category: AestheticProcedureCategory;
  procedureCode?: string;
  defaultDeviceOrMaterial?: string;
  defaultTargetArea?: string;
  defaultParameters?: string;
  defaultAnesthesia?: string;
  defaultTechnique?: string;
  defaultFollowUpAr?: string;
  defaultFollowUpEn?: string;
  defaultFee?: number;
  requiresConsent?: boolean;
  relevantFields: ProcedureConditionalFieldKey[];
  keywords?: string[];
}

export interface ProcedureEntry {
  id: string;
  name: string;
  nameEn?: string;
  category: AestheticProcedureCategory;
  deviceOrMaterial?: string;
  targetArea?: string;
  parameters?: string;
  sessionNumber?: number;
  totalSessions?: number;
  fee?: number;
  notes?: string;
  catalogItemId?: string;
  procedureCode?: string;
  status?: ProcedureStatus;
  indication?: string;
  anatomicalSite?: string;
  laterality?: ProcedureLaterality;
  technique?: string;
  anesthesia?: string;
  findings?: string;
  complications?: string;
  consentStatus?: ProcedureConsentStatus;
  operatorName?: string;
  performedAt?: string;
  followUpInstructions?: string;
  includeInReport?: boolean;
  includeInBilling?: boolean;
}

export interface BeforeAfterPhotoPair {
  id: string;
  patientId: string;
  visitId: string;
  procedureTitle: string;
  beforeImageUrl: string;
  afterImageUrl: string;
  beforeAssetId?: string;
  afterAssetId?: string;
  dateBefore: string;
  dateAfter: string;
  notes?: string;
}

export interface SessionTrackerState {
  packageName: string;
  currentSession: number;
  totalSessions: number;
  nextRecommendedDate?: string;
  completedDates: string[];
}

// ============================================================================
// 5. Clinical Terminology, Phrase Templates & Autocomplete Architecture
// ============================================================================

export type ClinicalFieldKey =
  | 'chiefComplaint'
  | 'historyOfPresentIllness'
  | 'examinationFindings'
  | 'diagnosis'
  | 'procedures'
  | 'labs'
  | 'radiology'
  | 'pathology'
  | 'medications'
  | 'clinicalAdvice';

export type ExtendedClinicalFieldKey =
  | ClinicalFieldKey
  | 'pastMedicalHistory'
  | 'pastSurgicalHistory'
  | 'medicationHistory'
  | 'drugAllergies'
  | 'familyHistory'
  | 'socialHistory'
  | 'specialtyHistory'
  | 'differentialDiagnosis'
  | 'otherInvestigations'
  | 'treatmentPlan'
  | 'followUpPlan'
  | 'referralReason'
  | 'procedureNotes';

export type ClinicalReviewStatus =
  | 'clinically_reviewed'
  | 'draft_reference'
  | 'local_clinic_custom';

export type SafetyReferenceStatus =
  | 'verified_monograph'
  | 'clinical_guideline'
  | 'unknown';

export interface TerminologyCatalogMetadata {
  catalogId: string;
  specialtyId: SpecialtyId | 'shared';
  version: string;
  sourceAttribution: string;
  licenseInfo: string;
  lastUpdated: string;
  reviewStatus: ClinicalReviewStatus;
  entryCount: number;
}

export interface ClinicalPhraseTemplate {
  id: string;
  fieldType: ExtendedClinicalFieldKey;
  specialtyIds: (SpecialtyId | 'shared')[];
  titleAr: string;
  titleEn: string;
  category: string;
  bodyAr: string;
  bodyEn: string;
  tags?: string[];
  keywords?: string[];
  isStructuredSoap?: boolean;
  sourceAttribution?: string;
  reviewStatus?: ClinicalReviewStatus;
}

export interface AutocompleteItem {
  id: string;
  value: string;
  labelAr?: string;
  labelEn?: string;
  category?: string;
  fieldType?: ClinicalFieldKey;
  extendedFieldType?: ExtendedClinicalFieldKey;
  defaultDoseOrDetail?: string;
  icdCode?: string;
  canonicalId?: string;
  snomedCode?: string;
  genericDrugId?: string;
  keywords?: string[];
  synonyms?: string[];
  abbreviations?: string[];
  specialtyIds?: SpecialtyId[];
  crossSpecialtyIds?: SpecialtyId[];
  priority?: number;
  isTemplate?: boolean;
  templateBody?: string;
  sourceAttribution?: string;
  reviewStatus?: ClinicalReviewStatus;
  safetyReferenceStatus?: SafetyReferenceStatus;
  doseLimitSource?: string;
  maxSingleDoseMg?: number;
  maxDailyDoseMg?: number;
  lethalDoseMg?: number;
  pediatricMgPerKg?: number;
  pregnancyRisk?: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  lactationRisk?: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  renalAdjustmentRequired?: boolean;
  renalAdjustmentNote?: string;
  hepaticAdjustmentRequired?: boolean;
  hepaticAdjustmentNote?: string;
}

export interface ClinicalFieldCoverageReportItem {
  specialtyId: SpecialtyId;
  fieldKey: ExtendedClinicalFieldKey;
  autocompleteCount: number;
  templateCount: number;
  hasAutocomplete: boolean;
  hasPhraseTemplates: boolean;
  hasContextualAiValidation: boolean;
  hasMedicationSafetyEngine: boolean;
  status: 'covered' | 'partial' | 'missing';
}

// ============================================================================
// 6. LOGOS Clinical Assistant & Independent Medication Safety Engine
// ============================================================================

export type CopilotAlertSeverity =
  | 'info'
  | 'caution'
  | 'warning'
  | 'high_risk'
  | 'critical_red';

export type CopilotAlertCategory =
  | 'drug_interaction'
  | 'overdose'
  | 'lethal_dose'
  | 'allergy_conflict'
  | 'pediatric_dose_error'
  | 'clinical_red_flag'
  | 'pregnancy_lactation_risk'
  | 'renal_hepatic_adjustment'
  | 'duplicate_therapy'
  | 'guideline_gap'
  | 'missing_clinical_data'
  | 'clinical_contradiction'
  | 'duplicate_investigation'
  | 'unknown_safety_reference'
  | 'concentration_mismatch';

export type MedicationRiskClassification =
  | 'known_contraindication'
  | 'major_interaction'
  | 'dose_related_toxicity'
  | 'potential_interaction_review'
  | 'duplicate_active_ingredient'
  | 'allergy_match'
  | 'unknown_or_insufficient_data';

export interface CopilotClinicalAlert {
  id: string;
  category: CopilotAlertCategory;
  severity: CopilotAlertSeverity;
  riskClassification?: MedicationRiskClassification;
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  offendingItems: string[];
  recommendedActionAr?: string;
  recommendedActionEn?: string;
  safeAlternativeAr?: string;
  safeAlternativeEn?: string;
  evidenceSource?: string;
  ruleId?: string;
  isDeterministicRule?: boolean;
  requiresOverride?: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  overrideReason?: string;
}

export interface CopilotOverrideRecord {
  alertId: string;
  category: CopilotAlertCategory;
  severity: CopilotAlertSeverity;
  offendingItems: string[];
  reason: string;
  doctorName: string;
  overriddenAt: string;
}

export interface CopilotQuickSuggestion {
  id: string;
  targetField: ClinicalFieldKey;
  extendedTargetField?: ExtendedClinicalFieldKey;
  label: string;
  labelAr?: string;
  detail?: string;
  confidence?: number;
  diagnosticType?: 'lab' | 'radiology' | 'pathology';
  medicationDraft?: Partial<PrescriptionItem>;
}

export interface CopilotLiveInsight {
  status: 'idle' | 'listening' | 'analyzing' | 'ready' | 'caution' | 'alert_red';
  activeSection?: ClinicalConsultationSectionId;
  differentialDiagnoses: CopilotQuickSuggestion[];
  suggestedLabs: CopilotQuickSuggestion[];
  suggestedImaging: CopilotQuickSuggestion[];
  suggestedPathology: CopilotQuickSuggestion[];
  suggestedTreatments: CopilotQuickSuggestion[];
  suggestedScoringSystems?: string[];
  alerts: CopilotClinicalAlert[];
  clinicalNoteAr?: string;
  clinicalNoteEn?: string;
  redFlagsDetected?: string[];
  disclaimerEn?: string;
  disclaimerAr?: string;
  updatedAt: string;
}

export interface MedicationSafetyValidationSummary {
  checkedAt: string;
  engineVersion: string;
  hasCriticalAlerts: boolean;
  hasHighRiskAlerts: boolean;
  hasUnknownReferences: boolean;
  alerts: CopilotClinicalAlert[];
  checkedDrugCount: number;
  unknownDrugs: string[];
}

// ============================================================================
// 7. Pediatrics Visual Education Studio & Clinical Charts Suite (Phase 7)
// ============================================================================

export interface PediatricGrowthPoint {
  date: string;
  ageMonths: number;
  weightKg: number;
  heightCm: number;
  headCircumferenceCm?: number;
  bmi?: number;
  weightPercentile?: number;
  weightZScore?: number;
  heightPercentile?: number;
  heightZScore?: number;
  headPercentile?: number;
  bmiPercentile?: number;
}

export interface PediatricVaccineRecord {
  id: string;
  name: string;
  nameAr: string;
  recommendedAgeMonths: number;
  status: 'given' | 'due_now' | 'upcoming' | 'overdue';
  dateGiven?: string;
  batchNumber?: string;
}

export interface PediatricMilestoneCheck {
  id: string;
  domain: 'gross_motor' | 'fine_motor' | 'language' | 'social';
  ageMonths: number;
  labelAr: string;
  labelEn: string;
  achieved: boolean;
}

export interface PediatricCalculatedDose {
  drugName: string;
  doseMgPerKg: string;
  concentrationLabel?: string;
  calculatedMgPerDose?: number;
  calculatedMlPerDose?: number;
  calculatedVolumeOrDose: string;
  frequency: string;
  maxDailyLimitExceeded?: boolean;
}

export type PediatricVisualTopicCategory =
  | 'fever_care'
  | 'ors_hydration'
  | 'inhaler_spacer'
  | 'ear_eye_drops'
  | 'danger_signs'
  | 'nutrition_feeding'
  | 'vaccination_aftercare';

export type PediatricEducationStudioCategory =
  | 'infant_care'
  | 'breastfeeding'
  | 'formula_feeding'
  | 'infant_nutrition'
  | 'child_nutrition'
  | 'growth_development'
  | 'developmental_milestones'
  | 'vaccination_schedules'
  | 'fever_management'
  | 'respiratory_infections'
  | 'gastrointestinal_conditions'
  | 'skin_conditions'
  | 'childhood_rashes'
  | 'common_pediatric_infections'
  | 'dehydration'
  | 'oral_dental_hygiene'
  | 'sleep_hygiene'
  | 'injury_prevention'
  | 'urgent_warning_signs'
  | 'common_pediatric_procedures';

export interface PediatricVisualEducationCard {
  id: string;
  category: PediatricVisualTopicCategory;
  studioCategory?: PediatricEducationStudioCategory;
  titleAr: string;
  titleEn: string;
  captionAr?: string;
  captionEn?: string;
  explanationAr?: string;
  explanationEn?: string;
  ageGroupAr?: string;
  ageGroupEn?: string;
  clinicalTopic?: string;
  illustrationKey?: string;
  licenseAttribution?: string;
  isEducationalOnly?: boolean;
  keyStepsAr: string[];
  keyStepsEn?: string[];
  includedInPrint?: boolean;
  sharedViaWhatsapp?: boolean;
}

export interface PediatricVitalCentiles {
  hrStatus?: 'low' | 'normal' | 'high';
  rrStatus?: 'low' | 'normal' | 'high';
  bpStatus?: 'normal' | 'elevated' | 'hypertensive';
}

export interface PediatricsVisitData {
  sex?: 'male' | 'female';
  ageMonths: number;
  weightKg: number;
  heightCm: number;
  headCircumferenceCm?: number;
  weightPercentile?: string;
  heightPercentile?: string;
  headPercentile?: string;
  bmiPercentile?: string;
  weightZScore?: number;
  heightZScore?: number;
  feedingType?: 'exclusive_breastfeeding' | 'formula' | 'mixed' | 'solid_family';
  vaccinesDueOrGiven: string[];
  vaccineRecords?: PediatricVaccineRecord[];
  developmentalMilestonesStatus: 'on_track' | 'monitor' | 'delayed';
  developmentalNotes?: string;
  milestoneChecks?: PediatricMilestoneCheck[];
  redFlagsChecked: string[];
  calculatedDoses: PediatricCalculatedDose[];
  growthHistory?: PediatricGrowthPoint[];
  vitalCentiles?: PediatricVitalCentiles;
  visualEducationShared?: PediatricVisualEducationCard[];
  dehydrationAssessment?: {
    level: 'none' | 'mild_moderate' | 'severe';
    score: number;
    signs: string[];
  };
  painAssessment?: {
    scale: 'wong_baker' | 'flacc';
    score: number;
    interpretation: string;
  };
  bilirubinAssessment?: {
    ageHours: number;
    totalBilirubinMgDl: number;
    gestationalAgeWeeks?: number;
    riskZone: 'low' | 'low_intermediate' | 'high_intermediate' | 'high';
    phototherapyIndicated: boolean;
  };
  midParentalHeight?: {
    fatherHeightCm: number;
    motherHeightCm: number;
    targetHeightCm: number;
    rangeMinCm: number;
    rangeMaxCm: number;
  };
}

// ============================================================================
// 8. Medications, Unified Investigations, Referral & Print Center
// ============================================================================

export interface PrescriptionItem {
  id: string;
  drugName: string;
  brandName?: string;
  genericName?: string;
  form?: string;
  dosage: string;
  dosageValue?: number;
  dosageUnit?: 'mg' | 'mcg' | 'g' | 'ml' | 'IU' | 'drops' | 'puffs' | 'units' | 'tab' | 'other';
  frequency: string;
  duration: string;
  quantity?: string;
  refills?: number;
  instructions?: string;
  route?:
    | 'oral'
    | 'iv'
    | 'im'
    | 'sc'
    | 'topical'
    | 'inhalation'
    | 'ophthalmic'
    | 'otic'
    | 'rectal'
    | 'sublingual'
    | 'intranasal';
  isWeightBased?: boolean;
  concentrationLabel?: string;
}

export type DiagnosticOrderStatus = 'requested' | 'in_progress' | 'completed' | 'cancelled';

export interface DiagnosticOrderItem {
  id: string;
  type: 'lab' | 'radiology' | 'pathology';
  extendedCategory?: 'lab' | 'radiology' | 'histopathology' | 'other';
  name: string;
  code?: string;
  clinicalIndication?: string;
  urgency: 'routine' | 'urgent';
  priority?: 'routine' | 'urgent' | 'stat';
  status?: DiagnosticOrderStatus;
  orderSetName?: string;
  notes?: string;
  resultSummary?: string;
  isAbnormal?: boolean;
  attachmentAssetIds?: string[];
  orderedAt?: string;
  completedAt?: string;
}

export interface ReferralLetterData {
  id: string;
  referredToDoctorName: string;
  referredToSpecialty: string;
  referredToHospitalOrClinic?: string;
  urgency?: 'routine' | 'urgent' | 'emergency';
  language?: UiLanguage | 'bilingual';
  openingGreeting: string;
  clinicalSummary: string;
  reasonForReferral: string;
  additionalComments?: string;
  attachedDiagnostics?: string[];
  includeDoctorSignature?: boolean;
  includeDoctorStamp?: boolean;
  detachedFromVisitRecord?: boolean;
  createdAt: string;
}

export type PrintDocumentMode =
  | 'prescription_only'
  | 'full_report_without_rx'
  | 'full_report_with_rx'
  | 'referral_letter';

export type PrintCenterDocumentType =
  | PrintDocumentMode
  | 'complete_consultation_report'
  | 'procedure_report'
  | 'patient_education_handout';

export interface StructuredPrescription {
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  examinationFindings?: string;
  diagnosis?: string;
  medications: PrescriptionItem[];
  diagnostics?: DiagnosticOrderItem[];
  procedures?: ProcedureEntry[];
  clinicalAdvice?: string;
  followUpDate?: string;
}

// ============================================================================
// 9. Voice-to-Full-Report AI
// ============================================================================

export interface VoiceFullReportResult {
  rawTranscript: string;
  filteredClinicalTranscript: string;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  pastMedicalAndSurgicalHistory: string;
  physicalExamination: string;
  provisionalDiagnosis: string;
  proceduresPerformed: ProcedureEntry[];
  diagnosticOrders: DiagnosticOrderItem[];
  medications: PrescriptionItem[];
  treatmentPlanAndAdvice: string;
  followUpDate?: string;
  confidenceScore: number;
}

// ============================================================================
// 10. Patient Record, Visit, Structured History/Exam, Queue & Audit Logs
// ============================================================================

export type VisitKind = 'consultation' | 'follow_up' | 'procedure' | 'lab_radiology_only';

export type QueueStatus =
  | 'waiting'
  | 'in_consultation'
  | 'awaiting_diagnostics'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface StructuredHistoryNotes {
  pastMedicalHistory?: string;
  pastSurgicalHistory?: string;
  medicationHistory?: string;
  drugAllergiesNotes?: string;
  familyHistory?: string;
  socialHistory?: string;
  specialtySpecificHistory?: string;
}

export interface ClinicalScoringEntry {
  id: string;
  scaleName: string;
  scoreValue: string | number;
  interpretation: string;
  recordedAt: string;
}

export interface StructuredExaminationNotes {
  generalExamination?: string;
  systemSpecificExamination?: string;
  specialtySpecificExamination?: string;
  scoringResults?: ClinicalScoringEntry[];
}

export interface PatientRecord {
  id: string;
  fileNumber: string;
  fullName: string;
  age: number;
  ageUnit?: 'years' | 'months';
  gender: 'male' | 'female';
  phone: string;
  address?: string;
  bloodGroup?: string;
  preferredLanguage?: UiLanguage;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  latestWeightKg?: number;
  latestEgfr?: number;
  hasHepaticImpairment?: boolean;
  emergencyContact?: string;
  allergies: string[];
  chronicDiseases: string[];
  pastSurgeries: string[];
  currentMedications: string[];
  beforeAfterGallery?: BeforeAfterPhotoPair[];
  sessionTrackers?: SessionTrackerState[];
  createdAt: string;
  updatedAt: string;
  importedFromLegacy?: boolean;
  schemaVersion?: number;
}

export interface ReceptionSafePatientView {
  id: string;
  fileNumber: string;
  fullName: string;
  age: number;
  ageUnit?: 'years' | 'months';
  gender: 'male' | 'female';
  phone: string;
  address?: string;
  createdAt: string;
}

export interface VisitPrintLogItem {
  mode: PrintDocumentMode;
  documentType?: PrintCenterDocumentType;
  paperSize: PrintPaperSize;
  language?: UiLanguage | 'bilingual';
  printedAt: string;
}

export interface ClinicalVisit {
  id: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: 'male' | 'female';
  patientPhone: string;
  specialtyId: SpecialtyId;
  visitKind: VisitKind;
  queueNumber: number;
  status: QueueStatus;
  visitDate: string;
  feeCharged?: number;
  paymentStatus?: 'paid' | 'unpaid' | 'partial' | 'exempt';
  assignedDoctorName?: string;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  structuredHistory?: StructuredHistoryNotes;
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    rr?: string;
    spo2?: string;
    weight?: string;
    height?: string;
    rbs?: string;
  };
  examinationFindings: string;
  structuredExamination?: StructuredExaminationNotes;
  diagnosis: string;
  differentialDiagnoses?: string[];
  icdCode?: string;
  procedures: ProcedureEntry[];
  diagnostics: DiagnosticOrderItem[];
  prescriptions: PrescriptionItem[];
  clinicalAdvice: string;
  nextFollowUpDate?: string;
  anatomyPins?: AnatomicalPinMark[];
  anatomySnapshots?: AnatomySnapshot[];
  dentalChart?: DentalToothRecord[];
  pediatricsData?: PediatricsVisitData;
  referralLetter?: ReferralLetterData;
  copilotOverrides?: CopilotOverrideRecord[];
  printHistory?: VisitPrintLogItem[];
  createdAt: string;
  updatedAt: string;
  schemaVersion?: number;
}

export type MediaAssetKind =
  | 'clinic_logo'
  | 'doctor_signature'
  | 'doctor_stamp'
  | 'before_after'
  | 'anatomy_snapshot'
  | 'attachment'
  | 'imported_source_file';

export interface MediaAssetRecord {
  id: string;
  kind: MediaAssetKind;
  ownerId: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  label?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicalDraftSnapshot {
  draftKey: string;
  visitId: string;
  patientId: string;
  payload: Partial<ClinicalVisit>;
  savedAt: string;
}

export interface AuditLogEntry {
  id: string;
  action:
    | 'visit_saved'
    | 'visit_deleted'
    | 'prescription_printed'
    | 'report_printed'
    | 'pediatric_handout_printed'
    | 'referral_created'
    | 'patient_created'
    | 'settings_updated'
    | 'copilot_alert_acknowledged'
    | 'copilot_alert_overridden'
    | 'backup_exported'
    | 'backup_restored'
    | 'legacy_import_dry_run'
    | 'legacy_import_committed'
    | 'legacy_import_rolled_back'
    | 'role_access_denied';
  actorName: string;
  actorRole?: UserRole;
  targetLabel: string;
  details?: string;
  createdAt: string;
}

// ============================================================================
// 11. Python Finance Analytics & Staged Import/Migration Center (Phase 3.2)
// ============================================================================

export type FinancePeriodPreset = '30d' | '90d' | '6m' | '1y' | 'custom';

export interface ClinicExpenseRecord {
  id: string;
  title: string;
  category: 'rent' | 'salaries' | 'consumables' | 'devices' | 'utilities' | 'other';
  amount: number;
  date: string;
}

export interface ClinicFinanceDataPoint {
  dateLabel: string;
  revenue: number;
  expenses: number;
  netProfit: number;
  patientsCount: number;
}

export interface ClinicFinanceAnalyticsResult {
  periodLabel: string;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitMarginPercent: number;
  totalConsultationsCount: number;
  totalProceduresCount: number;
  averageRevenuePerPatient: number;
  series: ClinicFinanceDataPoint[];
  topProcedures: { name: string; count: number; revenue: number }[];
  generatedByEngine: 'python_pyodide' | 'ts_fallback';
}

export type SupportedImportFormat =
  | 'csv'
  | 'xlsx'
  | 'xls'
  | 'json'
  | 'xml'
  | 'txt'
  | 'pdf'
  | 'docx'
  | 'image'
  | 'dicom'
  | 'hl7_fhir'
  | 'unknown';

export type ImportWorkflowStage =
  | 'upload'
  | 'detect_extract'
  | 'map_fields'
  | 'preview_validate'
  | 'confirm_import'
  | 'report';

export interface ImportFieldMapping {
  sourceColumn: string;
  targetLogosField:
    | 'fullName'
    | 'fileNumber'
    | 'phone'
    | 'age'
    | 'gender'
    | 'address'
    | 'allergies'
    | 'chronicDiseases'
    | 'chiefComplaint'
    | 'diagnosis'
    | 'medications'
    | 'visitDate'
    | 'notes'
    | 'ignore';
  sampleValues: string[];
  autoConfidence: 'high' | 'medium' | 'low';
}

export interface ImportValidationIssue {
  rowIndex: number;
  field: string;
  severity: 'error' | 'warning' | 'duplicate';
  messageAr: string;
  messageEn: string;
}

export interface ImportedPatientRecord {
  sourceRowIndex: number;
  mappedPatient: Partial<PatientRecord>;
  mappedLastVisit?: Partial<ClinicalVisit>;
  unmappedRawFields: Record<string, string>;
  confidence: 'high' | 'medium' | 'low';
  isDuplicate?: boolean;
  duplicatePatientId?: string;
  validationIssues?: ImportValidationIssue[];
  notes?: string;
}

export interface ImportBatchReport {
  batchId: string;
  fileName: string;
  detectedFormat: SupportedImportFormat;
  extractionMode: 'structured_tabular' | 'text_assisted' | 'attachment_archived_only';
  isDryRun: boolean;
  totalRows: number;
  validRows: number;
  importedPatientsCount: number;
  importedVisitsCount: number;
  duplicatesDetected: number;
  errorsCount: number;
  warningsCount: number;
  preservedSourceAssetId?: string;
  importedPatientIds: string[];
  importedVisitIds: string[];
  canRollback: boolean;
  rolledBackAt?: string;
  createdAt: string;
}
