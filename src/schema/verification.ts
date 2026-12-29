import { validVerificationMethod, type verificationMethods } from './field-model';

export type VerificationMethod = (typeof verificationMethods)[number];
export type VerificationStatus = 'verified' | 'cancelled' | 'denied' | 'expired' | 'failed';
export interface VerificationRequest {
  tenantId: string;
  userId: string;
  moduleId: string;
  screenId: string;
  method: VerificationMethod;
  signal: AbortSignal;
}
export type VerificationHandler = (request: VerificationRequest) => Promise<VerificationStatus>;

// Each screen and account owns one pending challenge. Never forward provider objects or errors.
export function verificationSession() {
  let pending: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    const current = pending;
    pending = undefined;
    clearTimeout(timer);
    current?.abort();
  }
  function start(
    handler: VerificationHandler | undefined,
    scope: Omit<VerificationRequest, 'method' | 'signal'>,
    method: unknown,
    finish: (status: VerificationStatus) => void
  ) {
    if (pending) return;
    if (typeof handler !== 'function' || !validVerificationMethod(method)) {
      finish('failed');
      return;
    }
    const controller = new AbortController();
    pending = controller;
    const deadline = Date.now() + 120000;
    function settle(result: unknown) {
      if (pending !== controller) return;
      const status =
        Date.now() >= deadline
          ? 'expired'
          : result === 'verified' || result === 'cancelled' || result === 'denied' || result === 'expired'
          ? result
          : 'failed';
      if (status === 'expired') cancel();
      else {
        pending = undefined;
        clearTimeout(timer);
      }
      finish(status);
    }
    timer = setTimeout(() => settle('expired'), 120000);
    try {
      Promise.resolve(handler({ ...scope, method, signal: controller.signal })).then(settle, () =>
        settle('failed')
      );
    } catch {
      settle('failed');
    }
  }
  return { start, cancel };
}
