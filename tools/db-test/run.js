// Local database check: spins up a throwaway Postgres, applies a small
// stand-in for Supabase (supabase-shim.sql), then the project's migrations,
// the seed and supabase/checks/database_checks.sql.
// Usage (from this folder):  npm install   then   npm test
const path = require('path'), fs = require('fs');
const EmbeddedPostgres = require('embedded-postgres').default;
const { Client } = require('pg');

(async () => {
  const proj = path.resolve(__dirname, '..', '..');
  const dataDir = path.join(require('os').tmpdir(), '4rent-pg-' + Date.now());
  const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: 'postgres', password: 'postgres', port: 54329, persistent: true, onLog: () => {}, onError: () => {} });
  await pg.initialise();
  await pg.start();
  const c = new Client({ host: 'localhost', port: 54329, user: 'postgres', password: 'postgres', database: 'postgres' });
  await c.connect();
  const notices = [];
  c.on('notice', n => notices.push(n.message));
  const run = async (label, file) => {
    try {
      await c.query(fs.readFileSync(file, 'utf8'));
      console.log('applied', label);
    } catch (e) {
      console.log('FAILED in', label, '\n ', e.message, e.where || '');
      throw e;
    }
  };
  let code = 0;
  try {
    await run('supabase shim', path.join(__dirname, 'supabase-shim.sql'));
    const migDir = path.join(proj, 'supabase', 'migrations');
    for (const f of fs.readdirSync(migDir).sort()) await run(f, path.join(migDir, f));
    await run('seed.sql', path.join(proj, 'supabase', 'seed.sql'));
    await run('database_checks.sql', path.join(proj, 'supabase', 'checks', 'database_checks.sql'));
  } catch (e) {
    code = 1;
  } finally {
    console.log(notices.join('\n'));
    await c.end();
    await pg.stop();
    // Windows can keep the data folder locked for a moment after Postgres stops
    try { fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { }
    process.exit(code);
  }
})();
