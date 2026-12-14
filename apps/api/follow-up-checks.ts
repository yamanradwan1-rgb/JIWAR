import type { Pool } from 'pg';
import { processServiceFollowUp } from '../../modules/notifications/index.ts';

/** Explicit local host composition only; a separate, bounded due-job
 * lane. It does not share the service wake loop or publish to a channel.
 * Stop before closing the owning pool. The DB transaction is the claim. */
export function startFollowUpChecks(
  projector: Pool, property: Readonly<{ organizationId:string; propertyId:string }>,
  report: (fault:'review'|'retry'|'paused')=>void
) {
  const scope = {organizationId:property.organizationId, propertyId:property.propertyId};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active: Promise<void> | undefined;
  let stopped = false, faults = 0;
  function schedule(ms:number) {
    if (stopped) return;
    timer = setTimeout(()=>{void drain();}, ms);
    timer.unref();
  }
  function stop() {
    stopped = true;
    clearTimeout(timer);
  }
  function alert(kind: Parameters<typeof report>[0]) {
    try { report(kind); } catch { stop(); }
  }
  async function tick() {
    for (let count=0; count<8 && !stopped; count++) {
      const outcome = await processServiceFollowUp(projector, scope);
      if (stopped) return;
      if (outcome.kind === 'idle') {
        faults = 0;
        return schedule(1000);
      }
      if (outcome.kind !== 'processed') {
        // An uncertain COMMIT is not permission for an external resend.
        // The next read of committed pending work reconciles the result.
        if (++faults >= 4) { stop(); return alert('paused'); }
        alert('retry');
        return schedule(500 * 2 ** (faults-1));
      }
      if (outcome.decision === 'review') alert('review');
      faults = 0;
    }
    schedule(50);
  }
  function drain() {
    if (stopped) return Promise.resolve();
    if (!active) {
      clearTimeout(timer);
      active = tick().finally(()=>{ active=undefined; });
    }
    return active;
  }
  schedule(0);
  return { drain, async close() { stop(); await active; } };
}
