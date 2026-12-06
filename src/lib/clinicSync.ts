'use client';

import { useCallback, useEffect, useState } from 'react';
import { safeReadStorage, safeWriteStorage } from '@/lib/safeStorage';

/**
 * Safe cross-tab synchronized storage hook for clinical workspace state.
 * Preserves local offline resilience while listening to same-origin storage events.
 */
export function useSafeClinicStorage<T>(
  storageKey: string,
  fallbackValue: T
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() =>
    safeReadStorage<T>(storageKey, fallbackValue)
  );

  useEffect(() => {
    setValue(safeReadStorage<T>(storageKey, fallbackValue));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey) return;
      setValue(safeReadStorage<T>(storageKey, fallbackValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const setPersistedValue: React.Dispatch<React.SetStateAction<T>> = useCallback(
    (updater) => {
      setValue((prev) => {
        const next =
          typeof updater === 'function'
            ? (updater as (current: T) => T)(prev)
            : updater;
        safeWriteStorage(storageKey, next);
        return next;
      });
    },
    [storageKey]
  );

  return [value, setPersistedValue];
}
