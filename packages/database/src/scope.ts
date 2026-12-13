import { DatabaseError, type Pool, type PoolClient } from 'pg';
import { Buffer } from 'node:buffer';
import { setTimeout as delay } from 'node:timers/promises';

type Scope = Readonly<{
  organizationId: string;
  propertyId: string;
  subjectId: string;
  stayId: string;
}>;

/** The transport lost confirmation. Reconcile by the original authenticated intent. */
export class CommitUncertain extends Error {
  constructor() {
    super('Commit outcome unknown; reconcile the original operation');
    this.name = 'CommitUncertain';
  }
}

function sqlState(error: unknown): string | undefined {
  if (error instanceof DatabaseError && typeof error.code === 'string') {
    return /^[A-Z0-9]{5}$/.test(error.code) ? error.code : undefined;
  }
}

function retryable(error: unknown, unique: readonly string[]) {
  const code = sqlState(error);
  if (code === '40001' || code === '40P01') return true;
  return code === '23505' && error instanceof DatabaseError &&
    typeof error.constraint === 'string' && unique.includes(error.constraint);
}

async function bind(client: PoolClient, values: string[] | null) {
  await client.query(`SET LOCAL search_path = pg_catalog;
    SET LOCAL lock_timeout = '1s';
    SET LOCAL statement_timeout = '3s';
    SET LOCAL idle_in_transaction_session_timeout = '5s'`);
  const identity = await client.query(`
    SELECT 1 FROM pg_roles
    WHERE rolname = current_user AND NOT rolsuper AND NOT rolbypassrls
      AND pg_has_role('jiwar_runtime','USAGE') AND NOT pg_has_role('jiwar_owner','MEMBER')`);
  if (identity.rowCount !== 1) throw new Error('Expected a dedicated runtime role');
  if (!values) return;
  await client.query(`
    SELECT set_config('jiwar.org_id', $1, true), set_config('jiwar.property_id', $2, true),
           set_config('jiwar.subject_id', $3, true), set_config('jiwar.stay_id', $4, true)`, values);
}

// The work callback must re-read grants on every attempt. No external I/O,
// BEGIN/COMMIT, session changes, response delivery or irreversible effects inside.
async function attempt<T>(pool: Pool, values: string[] | null, work: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  let committing = false;
  let discard = false;
  try {
    await client.query('BEGIN');
    await bind(client, values);
    const value = await work(client);
    committing = true;
    const result = await client.query('COMMIT');
    committing = false;
    if (result.command !== 'COMMIT') throw new Error('Database rolled back the operation');
    return value;
  } catch (error) {
    const code = sqlState(error);
    if (committing && (!code || code.startsWith('08') || code.startsWith('57') || code === '40003')) {
      discard = true;
      throw new CommitUncertain();
    }
    try { await client.query('ROLLBACK'); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}

/** Only call with a scope established by the server, never from a request body. */
export async function withGuestScope<T>(
  pool: Pool, scope: Scope, work: (client: PoolClient) => Promise<T>, retryUnique: readonly string[] = []
): Promise<T> {
  const values = [scope.organizationId, scope.propertyId, scope.subjectId, scope.stayId];
  if (values.some(x => typeof x !== 'string' || !x.trim() || x.includes('\0') || Buffer.from(x).toString() !== x)) {
    throw new Error('Incomplete guest scope');
  }
  return run(pool, values, work, retryUnique);
}

/** No tenant selected. Resolve and validate the session before binding any authority. */
export function withRuntimeTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>) {
  return run(pool, null, work, []);
}

async function run<T>(
  pool: Pool, values: string[] | null, work: (client: PoolClient) => Promise<T>, retryUnique: readonly string[]
): Promise<T> {
  for (let n = 1; ; n++) {
    try { return await attempt(pool, values, work); }
    catch (error) {
      if (n >= 3 || !retryable(error, retryUnique)) throw error;
      await delay(10 * n);
    }
  }
}
