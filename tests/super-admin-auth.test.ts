import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { isAuthorizedOwner } from '@/lib/super-admin-auth';

const req = (key?: string) =>
  new NextRequest('http://localhost/api/super-admin', { headers: key === undefined ? {} : { 'x-owner-key': key } });

describe('isAuthorizedOwner', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is off in every environment when no key is configured', () => {
    for (const env of ['development', 'test', 'production']) {
      vi.stubEnv('NODE_ENV', env);
      vi.stubEnv('SUPER_ADMIN_MASTER_KEY', '');
      expect(isAuthorizedOwner(req(''))).toBe(false);
      expect(isAuthorizedOwner(req('anything-at-all-123'))).toBe(false);
    }
  });

  it('rejects a short key and the .env.example placeholder', () => {
    vi.stubEnv('SUPER_ADMIN_MASTER_KEY', 'short-key');
    expect(isAuthorizedOwner(req('short-key'))).toBe(false);
    vi.stubEnv('SUPER_ADMIN_MASTER_KEY', 'replace-with-strong-owner-key');
    expect(isAuthorizedOwner(req('replace-with-strong-owner-key'))).toBe(false);
  });

  it('accepts only the exact configured key in the header', () => {
    vi.stubEnv('SUPER_ADMIN_MASTER_KEY', 'test-owner-key-0123456789');
    expect(isAuthorizedOwner(req('test-owner-key-0123456789'))).toBe(true);
    expect(isAuthorizedOwner(req('test-owner-key-012345678'))).toBe(false);
    expect(isAuthorizedOwner(req())).toBe(false);
  });
});
