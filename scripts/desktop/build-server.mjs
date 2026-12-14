// next build with the desktop setting on, the same way on every system.
import { execSync } from 'node:child_process';

const run = (command) => execSync(command, { stdio: 'inherit', env: { ...process.env, LOGOS_DESKTOP_BUILD: '1' } });
run('npm run build');
run('node scripts/desktop/bundle-server.mjs');
