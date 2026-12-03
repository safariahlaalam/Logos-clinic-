// src/data/medicalThemes.ts
export interface MedicalThemeOption {
  id: string;
  nameAr: string;
  nameEn: string;
  accent: string;
  mint: string;
  sage: string;
}

export const MEDICAL_THEME_22_COLORS: MedicalThemeOption[] = [
  { id: 'clinical_teal', nameAr: 'الفيروزي الطبي (الافتراضي)', nameEn: 'Clinical Teal', accent: '#0d9488', mint: '#ccfbf1', sage: '#99f6e4' },
  { id: 'cardiac_blue', nameAr: 'الأزرق القلبي', nameEn: 'Cardiac Blue', accent: '#0284c7', mint: '#e0f2fe', sage: '#bae6fd' },
  { id: 'emerald_care', nameAr: 'الزمردي السريري', nameEn: 'Emerald Care', accent: '#059669', mint: '#d1fae5', sage: '#a7f3d0' },
  { id: 'royal_indigo', nameAr: 'النيلي الملكي', nameEn: 'Royal Indigo', accent: '#4f46e5', mint: '#e0e7ff', sage: '#c7d2fe' },
  { id: 'surgical_navy', nameAr: 'الكحلي الجراحي', nameEn: 'Surgical Navy', accent: '#1d4ed8', mint: '#dbeafe', sage: '#bfdbfe' },
  { id: 'neuro_violet', nameAr: 'البنفسجي العصبي', nameEn: 'Neuro Violet', accent: '#7c3aed', mint: '#ede9fe', sage: '#ddd6fe' },
  { id: 'pediatric_sky', nameAr: 'السماوي للأطفال', nameEn: 'Pediatric Sky', accent: '#0ea5e9', mint: '#e0f2fe', sage: '#7dd3fc' },
  { id: 'derma_rose', nameAr: 'الوردي الجلدي والتجميلي', nameEn: 'Derma Rose', accent: '#e11d48', mint: '#ffe4e6', sage: '#fecdd3' },
  { id: 'obgyn_magenta', nameAr: 'الأرجواني النسائي', nameEn: 'OB/GYN Magenta', accent: '#c026d3', mint: '#fae8ff', sage: '#f5d0fe' },
  { id: 'ortho_slate', nameAr: 'الأردوازي للعظام', nameEn: 'Ortho Slate', accent: '#334155', mint: '#f1f5f9', sage: '#cbd5e1' },
  { id: 'dental_cyan', nameAr: 'السيان لطب الأسنان', nameEn: 'Dental Cyan', accent: '#0891b2', mint: '#cffafe', sage: '#a5f3fc' },
  { id: 'ophtha_sapphire', nameAr: 'الياقوتي للعيون', nameEn: 'Ophtha Sapphire', accent: '#2563eb', mint: '#dbeafe', sage: '#93c5fd' },
  { id: 'ent_amber', nameAr: 'العنبري للأذن والأنف', nameEn: 'ENT Amber', accent: '#d97706', mint: '#fef3c7', sage: '#fde68a' },
  { id: 'gastro_olive', nameAr: 'الزيتوني للهضمية', nameEn: 'Gastro Olive', accent: '#4d7c0f', mint: '#ecfccb', sage: '#d9f99d' },
  { id: 'urology_cobalt', nameAr: 'الكوبالت للمسالك', nameEn: 'Urology Cobalt', accent: '#0369a1', mint: '#e0f2fe', sage: '#bae6fd' },
  { id: 'oncology_plum', nameAr: 'البرقوقي للأورام', nameEn: 'Oncology Plum', accent: '#86198f', mint: '#fae8ff', sage: '#f0abfc' },
  { id: 'pulmo_cerulean', nameAr: 'الأزرق التنفسي', nameEn: 'Pulmo Cerulean', accent: '#0e7490', mint: '#cffafe', sage: '#67e8f9' },
  { id: 'endo_terracotta', nameAr: 'التيراكوتا للغدد', nameEn: 'Endo Terracotta', accent: '#c2410c', mint: '#ffedd5', sage: '#fed7aa' },
  { id: 'hemato_crimson', nameAr: 'القرمزي لأمراض الدم', nameEn: 'Hemato Crimson', accent: '#b91c1c', mint: '#fee2e2', sage: '#fecaca' },
  { id: 'nephro_pine', nameAr: 'الصنوبري للكلى', nameEn: 'Nephro Pine', accent: '#047857', mint: '#d1fae5', sage: '#6ee7b7' },
  { id: 'psych_lavender', nameAr: 'اللافندر للصحة النفسية', nameEn: 'Psych Lavender', accent: '#6d28d9', mint: '#ede9fe', sage: '#c4b5fd' },
  { id: 'executive_graphite', nameAr: 'الغرافيت التنفيذي', nameEn: 'Executive Graphite', accent: '#1e293b', mint: '#e2e8f0', sage: '#cbd5e1' },
];

export function applyMedicalThemeColor(themeId?: string) {
  if (typeof document === 'undefined') return;
  const found =
    MEDICAL_THEME_22_COLORS.find((t) => t.id === themeId) ||
    MEDICAL_THEME_22_COLORS[0];
  const root = document.documentElement;
  root.style.setProperty('--specialty-accent', found.accent);
  root.style.setProperty('--clinic-mint', found.mint);
  root.style.setProperty('--clinic-sage', found.sage);
}
