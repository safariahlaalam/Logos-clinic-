import path from 'node:path';

/**
 * Folder that holds .logos-data/ and data/. The desktop app sets LOGOS_HOME so
 * clinic files stay outside the program folder, which updates replace.
 */
export function clinicHome(): string {
  return process.env.LOGOS_HOME?.trim() || process.cwd();
}
