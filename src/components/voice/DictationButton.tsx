'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { finalTranscript, mergeDictation, type DictationLang } from '@/lib/voice/dictation';

/** Whether the clinic turned voice input on, and the language to listen in. */
export interface VoiceInputSettings {
  enabled: boolean;
  lang: DictationLang;
  setLang: (lang: DictationLang) => void;
}

const VoiceInputContext = createContext<VoiceInputSettings>({ enabled: false, lang: 'ar-IQ', setLang: () => undefined });

export function VoiceInputProvider({ enabled, initialLang, children }: { enabled: boolean; initialLang: DictationLang; children: React.ReactNode }) {
  const [lang, setLang] = useState<DictationLang>(initialLang);
  return <VoiceInputContext.Provider value={{ enabled, lang, setLang }}>{children}</VoiceInputContext.Provider>;
}

export function useVoiceInput(): VoiceInputSettings {
  return useContext(VoiceInputContext);
}

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

export function speechRecognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/**
 * A microphone button for one text field. Spoken text is added to the field's
 * current value; the doctor edits it like typed text. Hidden unless the clinic
 * turned voice input on and the browser supports it.
 */
export function DictationButton({
  value,
  onChange,
  multiline = false,
  disabled = false,
  className = '',
}: {
  value: string;
  onChange: (next: string) => void;
  multiline?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const { enabled, lang, setLang } = useVoiceInput();
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const recRef = useRef<Recognition | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => setSupported(speechRecognitionAvailable()), []);
  useEffect(() => () => recRef.current?.stop(), []);

  if (!enabled || !supported) return null;

  const toggle = () => {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const text = finalTranscript(ev.results, ev.resultIndex);
      if (text) onChange(mergeDictation(valueRef.current, text, multiline));
    };
    rec.onend = () => setListening(false);
    rec.onerror = (ev) => {
      setListening(false);
      setError(ev.error === 'not-allowed' ? (lang === 'ar-IQ' ? 'لم يُسمح باستخدام الميكروفون.' : 'Microphone access was not allowed.') : ev.error);
    };
    recRef.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  };

  const isAr = lang === 'ar-IQ';
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        aria-pressed={listening}
        aria-label={listening ? (isAr ? 'إيقاف الإملاء' : 'Stop dictation') : isAr ? 'إملاء صوتي' : 'Dictate'}
        title={listening ? (isAr ? 'إيقاف الإملاء' : 'Stop dictation') : isAr ? 'إملاء صوتي (عربي)' : 'Dictate (English)'}
        className={`flex h-6 w-6 items-center justify-center rounded-md transition disabled:opacity-40 ${
          listening ? 'animate-pulse bg-[var(--alert-critical)] text-white' : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-accent)]'
        }`}
      >
        {listening ? <Square className="h-3 w-3" /> : <Mic className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setLang(isAr ? 'en-US' : 'ar-IQ')}
        disabled={listening}
        title={isAr ? 'لغة الإملاء: عربي (اضغط للإنكليزية)' : 'Dictation language: English (click for Arabic)'}
        className="rounded px-1 font-mono text-[9px] font-bold text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)] disabled:opacity-40"
      >
        {isAr ? 'ع' : 'EN'}
      </button>
      {error && <span className="text-[10px] font-bold text-[var(--alert-critical)]">{error}</span>}
    </span>
  );
}
