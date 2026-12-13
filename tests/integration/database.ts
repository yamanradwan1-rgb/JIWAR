// Synthetic tests only. No connection string or pre-existing database is accepted.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { Pool } from 'pg';
import { migrate } from '../../packages/database/src/migrate.ts';

type Pools = { admin: Pool; runtime: Pool; issuer: Pool; projector: Pool };
type Lab = Pools & { restart: () => Promise<Pools> };
const host = '127.0.0.1';
const run = promisify(execFile);

async function portNumber() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, host, resolve);
  });
  const address = server.address();
  await new Promise<void>(resolve => server.close(() => resolve()));
  if (!address || typeof address === 'string') throw new Error('No loopback test port');
  return address.port;
}

function labBinaries() {
  const bin = process.env.JIWAR_PG_BIN;
  if (!bin || !isAbsolute(bin)) throw new Error('Set JIWAR_PG_BIN to a trusted PostgreSQL 17 bin directory');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('PG')));
  return (file: string, args: string[]) => run(join(bin, file), args, { env, timeout: 30000 });
}

async function bootstrap(admin: Pool, password: string, login: string, job: string) {
  // Password is ephemeral generated hex; configuration and commands are never printed.
  if (![password,login,job].every(v => /^[0-9a-f]{48}$/.test(v))) throw new Error('Invalid lab input');
  await admin.query(`CREATE ROLE jiwar_owner NOLOGIN;
    CREATE ROLE jiwar_runtime NOLOGIN;
    CREATE ROLE jiwar_authenticator NOLOGIN;
    CREATE ROLE jiwar_projector NOLOGIN;
    CREATE ROLE jiwar_test_projector LOGIN PASSWORD '${job}' IN ROLE jiwar_projector;
    CREATE ROLE jiwar_test_issuer LOGIN PASSWORD '${login}' IN ROLE jiwar_authenticator;
    CREATE ROLE jiwar_test_client LOGIN PASSWORD '${password}' IN ROLE jiwar_runtime`);
  await admin.query('CREATE DATABASE jiwar_test OWNER jiwar_owner');
}

export async function withDatabase(
  body: (lab: Lab) => Promise<void>,
  { max = 4 }: { max?: number } = {}
) {
  const pg = labBinaries();
  const version = await pg('postgres', ['--version']);
  if (!/PostgreSQL\) 17\./.test(version.stdout)) throw new Error('PostgreSQL 17 required');
  const port = await portNumber();
  const root = await mkdtemp(join(tmpdir(), 'jiwar-pg-'));
  const cluster = join(root, 'cluster');
  const pwfile = join(root, 'bootstrap');
  const adminPw = randomBytes(24).toString('hex');
  const clientPw = randomBytes(24).toString('hex');
  const issuerPw = randomBytes(24).toString('hex');
  const projectorPw = randomBytes(24).toString('hex');
  const options = { host, port, max, ssl: false, connectionTimeoutMillis: 2000 };
  const adminLogin = { ...options, user: 'jiwar_test_admin', password: adminPw };
  const control = (command: 'start' | 'stop') => pg('pg_ctl', ['-D', cluster, '-w', '-t', '15',
    ...(command === 'start' ? ['-l', join(root, 'server.log'), '-o',
      `-h ${host} -p ${port} -c unix_socket_directories='' -c max_connections=30`] : ['-m', 'smart']),
    command]);
  let pools: Pools | undefined;
  const open = () => pools = {
    projector: new Pool({ ...options, database:'jiwar_test', user:'jiwar_test_projector', password:projectorPw }),
    issuer: new Pool({ ...options, database: 'jiwar_test', user: 'jiwar_test_issuer', password: issuerPw }),
    admin: new Pool({ ...adminLogin, database: 'jiwar_test' }),
    runtime: new Pool({ ...options, database: 'jiwar_test', user: 'jiwar_test_client', password: clientPw }),
  };
  const close = async () => {
    if (pools) await Promise.all([pools.admin.end(), pools.runtime.end(), pools.issuer.end(), pools.projector.end()]);
    pools = undefined;
    const running = await access(join(cluster, 'postmaster.pid')).then(() => true, e => {
      if (e.code === 'ENOENT') return false;
      throw e;
    });
    if (running) await control('stop');
  };
  try {
    await writeFile(pwfile, adminPw + '\n', { flag: 'wx', mode: 0o600 });
    await pg('initdb', ['-D', cluster, '--no-locale', '-E', 'UTF8', '-U', adminLogin.user,
      '--auth-local=reject', '--auth-host=scram-sha-256', '--pwfile=' + pwfile]);
    await rm(pwfile);
    await control('start');
    const initial = new Pool({ ...adminLogin, database: 'postgres' });
    try { await bootstrap(initial, clientPw, issuerPw, projectorPw); } finally { await initial.end(); }
    const initialPools = open();
    await migrate(initialPools.admin);
    await body({ ...initialPools, restart: async () => {
      await close();
      await control('start');
      return open();
    } });
  } finally {
    await close();
    await rm(root, { recursive: true });
  }
}
