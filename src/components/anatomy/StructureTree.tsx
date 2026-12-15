'use client';

// One layer's structures in the studio's structure tree. Selecting here selects in
// 3D; a structure picked in 3D is shown and scrolled to here.

import { useEffect, useRef } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { TreeRow } from '@/lib/anatomy/workspaceTools';

interface Props {
  rows: TreeRow[];
  isAr: boolean;
  selectedId: string | null;
  hidden: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onHide: (ids: string[]) => void;
  onShow: (ids: string[]) => void;
}

const SIDE = { right: ['ي', 'R'], left: ['س', 'L'], '': ['', ''] } as const;

export function StructureTree({ rows, isAr, selectedId, hidden, onSelect, onHide, onShow }: Props) {
  const selectedRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);

  return (
    <ul className="mt-2 max-h-72 space-y-px overflow-y-auto border-t border-studio-line pt-1.5" data-testid="structure-tree">
      {rows.map((row) => {
        const ids = row.items.map((i) => i.id);
        const allHidden = ids.every((id) => hidden.has(id));
        const isSelected = Boolean(selectedId && ids.includes(selectedId));
        const firstShown = row.items.find((i) => !hidden.has(i.id)) ?? row.items[0];
        return (
          <li
            key={row.name}
            ref={isSelected ? selectedRef : undefined}
            style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 26px' }}
            className={`flex items-center gap-1 rounded-md px-1 ${isSelected ? 'bg-studio-accent/15' : 'hover:bg-studio-raised'}`}
          >
            <button
              type="button"
              onClick={() => (allHidden ? undefined : onSelect(firstShown.id))}
              disabled={allHidden}
              dir="ltr"
              className={`min-w-0 flex-1 truncate py-1 text-start text-[11px] ${isSelected ? 'font-semibold text-studio-accent' : allHidden ? 'text-studio-mute line-through' : 'text-studio-ink/90'}`}
              title={row.name}
            >
              {row.name}
            </button>
            {row.items.length > 1 &&
              row.items.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  disabled={hidden.has(i.id)}
                  onClick={() => onSelect(i.id)}
                  aria-label={`${row.name} ${i.side}`}
                  className={`rounded px-1 text-[10px] font-bold disabled:opacity-30 ${selectedId === i.id ? 'text-studio-accent' : 'text-studio-mute hover:text-studio-ink'}`}
                >
                  {SIDE[i.side][isAr ? 0 : 1]}
                </button>
              ))}
            <button
              type="button"
              onClick={() => (allHidden ? onShow(ids) : onHide(ids))}
              aria-label={allHidden ? (isAr ? `إظهار ${row.name}` : `Show ${row.name}`) : isAr ? `إخفاء ${row.name}` : `Hide ${row.name}`}
              className="rounded p-1 text-studio-mute hover:text-studio-ink"
            >
              {allHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
