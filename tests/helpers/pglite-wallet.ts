// Runs the real wallet migrations (in file-name order) in an in-memory Postgres (PGlite) for tests.

import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { WalletSqlRunner } from '@/lib/wallet/ledger';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../supabase/migrations');
const WALLET_MIGRATIONS = ['20261207000000_logos_wallet_ledger.sql', '20261208000000_logos_wallet_admin.sql'];

export async function createWalletDb() {
  const db = new PGlite();
  // Supabase's built-in roles, so the migration's grants run unchanged.
  await db.exec('create role anon; create role authenticated; create role service_role;');
  const sql = WALLET_MIGRATIONS.map((m) => fs.readFileSync(path.join(MIGRATIONS_DIR, m), 'utf8')).join(';\n');
  for (const m of WALLET_MIGRATIONS) await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, m), 'utf8'));

  const runner: WalletSqlRunner = {
    async call(fn, args) {
      const keys = Object.keys(args);
      const params = keys.map((k) => {
        const v = args[k];
        return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
      });
      const named = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
      const res = await db.query<{ result: unknown }>(`select public.${fn}(${named}) as result`, params);
      return res.rows[0]?.result;
    },
  };

  const one = async <T = Record<string, unknown>>(q: string, params: unknown[] = []) =>
    (await db.query<T>(q, params)).rows[0];
  const all = async <T = Record<string, unknown>>(q: string, params: unknown[] = []) =>
    (await db.query<T>(q, params)).rows;

  /** Sum of all ledger changes for a wallet — must always equal the available balance. */
  const ledgerSum = async (clinic: string, kind: string) =>
    Number((await one<{ s: string | number }>(
      'select coalesce(sum(units), 0) as s from public.logos_wallet_ledger where clinic_id = $1 and kind = $2',
      [clinic, kind]
    ))!.s);

  return { db, runner, sql, one, all, ledgerSum };
}

export function currentPeriod(offsetDays = 0) {
  const start = new Date(Date.now() - 86_400_000 + offsetDays * 86_400_000);
  const end = new Date(start.getTime() + 30 * 86_400_000);
  return { periodStart: start, periodEnd: end };
}
