// The separate local copy of the site: a Supabase database in Docker (nothing shared with the
// live project) and the dev server pointed at it. Emails are caught at http://127.0.0.1:54324.
// Needs Docker Desktop running. Run from the project root: node tools/local-env/dev.mjs
import { execSync, spawn } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';

process.env.PATH += ';C:\\Program Files\\Docker\\Docker\\resources\\bin';
const run = cmd => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const status = () => Object.fromEntries([...run('npx supabase status -o env').matchAll(/^(\w+)="(.*)"$/gm)].map(m => [m[1], m[2]]));

let keys;
try { keys = status(); } catch { keys = {}; }
if (!keys.API_URL) {
  // the linked project's REST version has no local image, so the CLI's own default is used
  const pin = 'supabase/.temp/rest-version', aside = `${pin}.off`;
  if (existsSync(pin)) renameSync(pin, aside);
  try { execSync('npx supabase start', { stdio: 'inherit' }); }
  finally { if (existsSync(aside)) renameSync(aside, pin); }
  keys = status();
}

// these win over .env.local, so the live database and the real mail account are never used
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: keys.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: keys.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: keys.SERVICE_ROLE_KEY,
  SMTP_HOST: '127.0.0.1', SMTP_PORT: '54325', SMTP_USER: 'local@4rent.example', SMTP_PASS: 'local',
  RESEND_API_KEY: '', ADMIN_EMAIL: 'staff@example.com', SITE_URL: 'http://127.0.0.1:3000',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: '', TURNSTILE_SECRET_KEY: '',
};
spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', '3000'], { stdio: 'inherit', env });
