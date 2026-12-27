/**
 * Runs a PostgreSQL test database just for Shopsmart, on port 5433, kept in the .local-db folder.
 * It uses the PostgreSQL programs installed on this computer, but not the databases already in them.
 *
 *   node scripts/db.mjs start   creates it the first time, then starts it
 *   node scripts/db.mjs stop    stops it; the data stays
 *   node scripts/db.mjs open    opens it, to look inside with SQL; type \q to leave
 */
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PORT = '5433';
const root = join(import.meta.dirname, '..');
const dataDir = join(root, '.local-db');
const envFile = join(root, '.env');
const passwordFile = join(root, '.db-password.tmp');

/** Set PG_BIN when PostgreSQL is installed somewhere else. */
function findPrograms() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const home = 'C:\\Program Files\\PostgreSQL';
  const versions = existsSync(home) ? readdirSync(home).filter((name) => /^\d+$/.test(name)) : [];
  const newest = versions.sort((a, b) => Number(b) - Number(a))[0];
  if (!newest) throw new Error('PostgreSQL was not found. Install it, or set PG_BIN to its "bin" folder.');
  return join(home, newest, 'bin');
}

const bin = findPrograms();

function run(program, args, { env = {}, input, quiet = false } = {}) {
  const result = spawnSync(join(bin, program), args, {
    env: { ...process.env, ...env },
    input,
    encoding: 'utf8',
    // The database keeps running after pg_ctl ends. Without "ignore" we would wait for it forever.
    stdio: quiet ? 'ignore' : 'pipe',
    windowsHide: true,
  });
  if (result.error) throw result.error;
  return result;
}

function must(result, what) {
  if (result.status !== 0) throw new Error(`${what} failed.\n${result.stderr ?? ''}`);
}

const isRunning = () => run('pg_ctl', ['status', '-D', dataDir], { quiet: true }).status === 0;

function startProgram() {
  if (isRunning()) return;
  const args = ['start', '-w', '-D', dataDir, '-l', join(dataDir, 'server.log')];
  const { status } = run('pg_ctl', args, { quiet: true });
  if (status !== 0) throw new Error('The test database did not start. The reason is in .local-db/server.log');
}

function create() {
  const adminPassword = randomBytes(24).toString('hex');
  const appPassword = randomBytes(24).toString('hex');

  console.log('Creating the test database. This happens only once...');
  writeFileSync(passwordFile, adminPassword);
  try {
    const options = ['-U', 'postgres', '-A', 'scram-sha-256', `--pwfile=${passwordFile}`, '-E', 'UTF8'];
    must(run('initdb', ['-D', dataDir, ...options, '--locale=C', '--locale-provider=builtin', '--builtin-locale=C.UTF-8']), 'Creating');
  } finally {
    rmSync(passwordFile, { force: true });
  }
  // Only this computer can connect.
  writeFileSync(join(dataDir, 'postgresql.auto.conf'), `port = ${PORT}\nlisten_addresses = '127.0.0.1'\n`);
  writeFileSync(
    envFile,
    [
      'HOST=127.0.0.1',
      'PORT=4100',
      `DATABASE_URL=postgres://shopsmart:${appPassword}@127.0.0.1:${PORT}/shopsmart`,
      '# Only for looking after the test database. The server never uses it.',
      `DB_ADMIN_PASSWORD=${adminPassword}`,
      '',
    ].join('\n'),
  );

  startProgram();
  // The server logs in as "shopsmart", which owns its own database but is not an administrator.
  const sql = `CREATE ROLE shopsmart LOGIN PASSWORD '${appPassword}';\nCREATE DATABASE shopsmart OWNER shopsmart;\n`;
  const connect = ['-h', '127.0.0.1', '-p', PORT, '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'];
  must(run('psql', connect, { env: { PGPASSWORD: adminPassword }, input: sql }), 'Preparing the database');
}

/** Adds settings that came with later features to an .env made earlier. */
function addNewSettings() {
  if (!existsSync(envFile)) return;
  const settings = {
    CODE_SECRET: () => randomBytes(32).toString('hex'),
    ACCESS_TOKEN_KEY: () =>
      generateKeyPairSync('ed25519').privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
  };
  const text = readFileSync(envFile, 'utf8');
  for (const [name, make] of Object.entries(settings)) {
    if (!new RegExp(`^${name}=`, 'm').test(text)) appendFileSync(envFile, `${name}=${make()}\n`);
  }
}

/** Removes a half-made database, so the next try starts clean. */
function undoCreate() {
  if (existsSync(join(dataDir, 'PG_VERSION')) && isRunning()) {
    run('pg_ctl', ['stop', '-w', '-D', dataDir, '-m', 'fast'], { quiet: true });
  }
  rmSync(dataDir, { recursive: true, force: true });
  rmSync(envFile, { force: true });
}

const command = process.argv[2];
try {
  if (command === 'start') {
    if (existsSync(join(dataDir, 'PG_VERSION'))) startProgram();
    else if (existsSync(envFile) || existsSync(dataDir)) {
      throw new Error('Move .env and .local-db away first, so that nothing in them is overwritten.');
    } else {
      try {
        create();
      } catch (error) {
        undoCreate();
        throw error;
      }
    }
    addNewSettings();
    console.log(`The test database is running on port ${PORT}.`);
  } else if (command === 'stop') {
    if (isRunning()) must(run('pg_ctl', ['stop', '-w', '-D', dataDir, '-m', 'fast']), 'Stopping');
    console.log('The test database is stopped.');
  } else if (command === 'open') {
    process.loadEnvFile(envFile);
    spawnSync(join(bin, 'psql'), [process.env.DATABASE_URL], { stdio: 'inherit' });
  } else {
    throw new Error('Use "start", "stop" or "open".');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
