'use client';

import { useEffect, useState } from 'react';
import type { InterfaceStyleId } from '@/lib/theme/interfaceStyles';

/** The interface style on the page now (html[data-ui-style]), following changes. */
export function useInterfaceStyleId(): InterfaceStyleId {
  const [id, setId] = useState<InterfaceStyleId>('standard');
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setId((root.dataset.uiStyle as InterfaceStyleId | undefined) ?? 'standard');
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ['data-ui-style'] });
    return () => mo.disconnect();
  }, []);
  return id;
}
