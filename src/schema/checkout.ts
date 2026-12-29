export type PaymentOutcome = 'success' | 'cancelled' | 'failed';
export type PaymentStatus = PaymentOutcome | 'idle' | 'pending' | 'checking' | 'unavailable';
export interface CheckoutScope {
  tenantId: string;
  userId: string;
  moduleId: string;
  screenId: string;
}
export type CheckoutRequest = CheckoutScope & { signal: AbortSignal };
export type PaymentRequest = CheckoutRequest & { reference: string };
export interface CheckoutProvider {
  /** Reserve an idempotent reference for the active order. Must never charge. */
  prepare(request: CheckoutRequest): Promise<string>;
  /** Open the approved payment UI. Completion is only a hint to recheck. */
  present(request: PaymentRequest): Promise<void>;
  /** Read service state. Retired means a different order is active and the prior one is settled. */
  reconcile(request: PaymentRequest): Promise<PaymentOutcome | 'pending' | 'retired'>;
}
export function supportsCheckout(provider?: CheckoutProvider): provider is CheckoutProvider {
  return (
    !!provider &&
    typeof provider.prepare === 'function' &&
    typeof provider.present === 'function' &&
    typeof provider.reconcile === 'function'
  );
}
type Storage = {
  getString(key: string): string | undefined;
  setString(key: string, value: string): void;
  delete(key: string): void;
};
export function checkoutSession(
  provider: CheckoutProvider,
  scope: CheckoutScope,
  storage: Storage,
  update: (status: PaymentStatus) => void
) {
  const key = '__checkout__:' + scope.screenId;
  let active = false;
  let ref: string | undefined;
  let task: AbortController | undefined;
  let terminal: PaymentOutcome | undefined;
  let callback: ((status: PaymentOutcome) => void) | undefined;
  const valid = (value: unknown): value is string =>
    typeof value === 'string' && /^txn_[A-Za-z0-9_-]{1,124}$/.test(value);
  function stop() {
    active = false;
    const old = task;
    task = undefined;
    old?.abort();
  }
  async function run(start?: (status: PaymentOutcome) => void) {
    if (!active || task) return;
    const controller = new AbortController();
    task = controller;
    const signal = controller.signal;
    const request = { ...scope, signal };
    const current = () => active && task === controller;
    let result: PaymentOutcome | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const saved = storage.getString(key);
      if (saved !== undefined && !valid(saved)) throw Error();
      if (ref && !saved) throw Error();
      if (ref && saved !== ref) {
        callback = undefined;
        terminal = undefined;
      }
      ref = saved;
      if (!ref && !start) {
        update('idle');
        return;
      }
      update('checking');
      // Never reopen a pending checkout. A new attempt requires a verified failure or cancellation.
      const fresh = start && (!ref || terminal === 'cancelled' || terminal === 'failed');
      timeout = setTimeout(() => {
        if (!current()) return;
        task = undefined;
        controller.abort();
        update(terminal === 'success' ? 'success' : ref ? 'pending' : 'unavailable');
      }, 120000);
      signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
      if (fresh) {
        const next = await provider.prepare(request);
        if (!current()) return;
        if (!valid(next)) throw Error();
        storage.setString(key, next);
        if (storage.getString(key) !== next) throw Error();
        ref = next;
        terminal = undefined;
        callback = start;
        update('pending');
        try {
          await provider.present({ ...request, reference: next });
        } catch {
          /* Service state decides the outcome. */
        }
        if (!current()) return;
      }
      if (!ref) return;
      const status = await provider.reconcile({ ...request, reference: ref });
      if (!current()) return;
      if (status === 'retired') {
        storage.delete(key);
        ref = undefined;
        callback = undefined;
        terminal = undefined;
        update('idle');
      } else if (terminal === 'success') {
        // A stale negative response cannot unlock another attempt on a paid order.
        update('success');
      } else if (status === 'success' || status === 'failed' || status === 'cancelled') {
        terminal = status;
        result = status;
        update(status);
      } else {
        terminal = undefined;
        update('pending');
      }
    } catch {
      if (!current()) return;
      if (terminal !== 'success') terminal = undefined;
      update(terminal ?? (ref ? 'pending' : 'unavailable'));
    } finally {
      clearTimeout(timeout);
      if (current()) task = undefined;
    }
    if (result && callback) {
      const complete = callback;
      callback = undefined;
      complete(result);
    }
  }
  return {
    resume() {
      active = true;
      void run();
    },
    pause: stop,
    dispose() {
      stop();
      callback = undefined;
    },
    start(done: (status: PaymentOutcome) => void) {
      void run(done);
    },
    refresh() {
      void run();
    },
  };
}
