// Voice input for text fields. The browser turns speech into text (Chrome
// sends the audio to Google, Edge to Microsoft), so it runs only after the
// clinic switches it on in its AI settings, which show that notice (plan
// decision P3). LOGOS never keeps audio: only the text reaches the field,
// where it can be edited before anything is saved.

export type DictationLang = 'ar-IQ' | 'en-US';

export const DICTATION_NOTICE: [string, string] = [
  'الإملاء الصوتي يستخدم خدمة التعرف على الكلام في المتصفح: Chrome يرسل الصوت إلى Google وEdge إلى Microsoft لتحويله إلى نص. لا تحفظ LOGOS أي تسجيل صوتي، ويبقى النص قابلاً للتعديل قبل الحفظ.',
  'Voice input uses the browser’s speech recognition: Chrome sends the audio to Google and Edge to Microsoft to turn it into text. LOGOS keeps no audio, and the text stays editable before it is saved.',
];

/** Adds spoken text to what the field already holds. */
export function mergeDictation(existing: string, spoken: string, multiline = false): string {
  const add = spoken.replace(/\s+/g, ' ').trim();
  if (!add) return existing;
  if (!existing.trim()) return add;
  if (multiline && existing.endsWith('\n')) return existing + add;
  return `${existing.replace(/\s+$/, '')} ${add}`;
}

/** Final (not interim) text from a recognition result list, starting at resultIndex. */
export function finalTranscript(results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>, from = 0): string {
  let text = '';
  for (let i = from; i < results.length; i++) {
    const r = results[i];
    if (r.isFinal !== false) text += `${r[0].transcript} `;
  }
  return text.trim();
}

export function defaultDictationLang(uiLanguage: 'ar' | 'en'): DictationLang {
  return uiLanguage === 'ar' ? 'ar-IQ' : 'en-US';
}
