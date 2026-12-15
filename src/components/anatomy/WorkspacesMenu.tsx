'use client';

// Saved studio workspaces: the camera, layers, hidden structures, cuts and selection,
// kept on this device. No patient data is stored in them.

import { useEffect, useRef, useState } from 'react';
import { Bookmark, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { SavedWorkspace } from '@/lib/anatomy/workspaceTools';

interface Props {
  isAr: boolean;
  workspaces: SavedWorkspace[];
  defaultName: string;
  message: string | null;
  regionName: (regionId: string) => string;
  onSave: (name: string) => void;
  onRestore: (w: SavedWorkspace) => void;
  onDelete: (id: string) => void;
}

export function WorkspacesMenu({ isAr, workspaces, defaultName, message, regionName, onSave, onRestore, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const save = () => {
    onSave(name.trim() || defaultName);
    setName('');
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        aria-expanded={open}
        data-testid="workspaces-button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold ${open ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink hover:bg-studio-line'}`}
      >
        <Bookmark className="h-3.5 w-3.5" />
        {isAr ? 'مساحات العمل' : 'Workspaces'}
      </button>
      {open && (
        <div
          className="fixed inset-x-3 bottom-4 z-50 rounded-xl border border-studio-line bg-studio-panel p-2.5 text-xs shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-full sm:mb-2 sm:w-72 ltr:sm:left-0 rtl:sm:right-0"
          data-testid="workspaces-menu"
        >
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder={defaultName}
              aria-label={isAr ? 'اسم مساحة العمل' : 'Workspace name'}
              className="min-w-0 flex-1 rounded-lg border border-studio-line bg-studio-bg2 px-2 py-1.5 text-studio-ink outline-none placeholder:text-studio-mute focus:border-studio-accent"
            />
            <button type="submit" data-testid="workspace-save" className="inline-flex items-center gap-1 rounded-lg bg-studio-accent px-2.5 font-semibold text-studio-bg">
              <Save className="h-3.5 w-3.5" />
              {isAr ? 'حفظ' : 'Save'}
            </button>
          </form>
          <p className="mt-1.5 text-[10px] text-studio-mute">
            {isAr
              ? 'تحفظ الكاميرا والطبقات والبنى المخفية والقص والتحديد على هذا الجهاز فقط، دون بيانات المريض.'
              : 'Saves the camera, layers, hidden structures, cuts and selection on this device only, without patient data.'}
          </p>
          {message && <p className="mt-1.5 text-[11px] text-studio-accent" role="status">{message}</p>}
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
            {workspaces.length === 0 && <li className="text-[11px] text-studio-mute">{isAr ? 'لا توجد مساحات محفوظة بعد.' : 'No saved workspaces yet.'}</li>}
            {workspaces.map((w) => (
              <li key={w.id} className="flex items-center gap-1.5 rounded-lg bg-studio-bg2 px-2 py-1.5" data-testid="workspace-item">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-studio-ink">{w.name}</p>
                  <p className="truncate text-[10px] text-studio-mute">
                    {regionName(w.state.regionId)} · {new Date(w.savedAt).toLocaleString(isAr ? 'ar' : 'en', { dateStyle: 'short', timeStyle: 'short' })}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="workspace-restore"
                  onClick={() => {
                    onRestore(w);
                    setOpen(false);
                  }}
                  className="rounded p-1 text-studio-accent hover:bg-studio-raised"
                  aria-label={isAr ? `استعادة ${w.name}` : `Restore ${w.name}`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(w.id)}
                  className="rounded p-1 text-studio-mute hover:bg-studio-raised hover:text-red-300"
                  aria-label={isAr ? `حذف ${w.name}` : `Delete ${w.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
