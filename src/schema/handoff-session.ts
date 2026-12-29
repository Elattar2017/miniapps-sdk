import { handoffTarget, type HandoffHandler, type HandoffStatus } from './handoff';

export function handoffSession() {
  let active: AbortController | undefined;
  function cancel() {
    const task = active;
    active = undefined;
    task?.abort();
  }
  async function start(
    handler: HandoffHandler | undefined,
    scope: { tenantId: string; moduleId: string; screenId: string; userId: string },
    action: Parameters<typeof handoffTarget>[0],
    finish: (status: HandoffStatus) => void
  ) {
    if (active) return;
    const target = handoffTarget(action);
    if (!target) return finish('invalid');
    if (typeof handler !== 'function') return finish('unavailable');
    const task = new AbortController();
    active = task;
    let status: HandoffStatus = 'unavailable';
    try {
      const result = await handler({ ...scope, ...target, signal: task.signal });
      if (
        result === 'opened' ||
        result === 'cancelled' ||
        result === 'copied' ||
        result === 'unconfirmed' ||
        result === 'denied'
      )
        status = result;
    } catch {
      /* Never forward platform errors or destinations to action handlers. */
    }
    if (active !== task) return;
    active = undefined;
    finish(status);
  }
  return { start, cancel };
}
