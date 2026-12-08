// Owner (LOGOS super admin) authentication for server routes.
// The key comes from SUPER_ADMIN_MASTER_KEY and is sent only in the x-owner-key header.

import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

export function isAuthorizedOwner(req: NextRequest): boolean {
  // The owner key must be configured. There is no built-in fallback in any
  // environment: without SUPER_ADMIN_MASTER_KEY owner access is switched off.
  const expectedKey = process.env.SUPER_ADMIN_MASTER_KEY?.trim() || '';
  // Too short, or still the .env.example placeholder: treat as not configured.
  if (expectedKey.length < 16 || expectedKey.startsWith('replace-with-')) return false;
  // Header only: query-string secrets leak into logs and browser history.
  const providedKey = (req.headers.get('x-owner-key') || '').trim();
  const a = Buffer.from(providedKey);
  const b = Buffer.from(expectedKey);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Id recorded in the wallet audit for owner actions. */
export const OWNER_ADMIN_ID = 'logos-owner';
