// src/lib/safeStorage.ts
// طبقة حماية شاملة للتخزين المحلي لمنع خطأ undefined is not an object (evaluating 't.forEach')

export function safeArray<T>(value: unknown, fallback: T[] = []): T[] {
  if (Array.isArray(value)) return value as T[];
  return fallback;
}

export function safeReadStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function safeWriteStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // تجاهل امتلاء التخزين المحلي بأمان
  }
}

export function sanitizeClinicStorage(): void {
  if (typeof window === 'undefined') return;

  const arrayKeys = [
    'logos_patients_v1',
    'logos_visits_v1',
    'logos_queue_v1',
    'logos_ledger_v1',
    'logos_appointments_v1',
    'logos_drug_templates_v1',
  ];

  arrayKeys.forEach((key) => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        window.localStorage.setItem(key, JSON.stringify([]));
        return;
      }
      if (key === 'logos_patients_v1') {
        const cleaned = parsed
          .filter((item) => item && typeof item === 'object')
          .map((p) => ({
            ...p,
            id: String(p.id || `pat_${Math.random().toString(36).slice(2, 9)}`),
            fullName: String(p.fullName || p.name || 'مريض غير مسمى'),
            allergies: Array.isArray(p.allergies)
              ? p.allergies.filter(Boolean)
              : typeof p.allergies === 'string' && p.allergies.trim() && p.allergies.trim() !== 'لا يوجد'
              ? [p.allergies.trim()]
              : [],
            chronicConditions: Array.isArray(p.chronicConditions) ? p.chronicConditions : [],
            visits: Array.isArray(p.visits) ? p.visits : [],
          }));
        window.localStorage.setItem(key, JSON.stringify(cleaned));
      }
    } catch {
      window.localStorage.setItem(key, JSON.stringify([]));
    }
  });
}
