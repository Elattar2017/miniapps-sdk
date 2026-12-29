/**
 * Telemetry Collector - Buffers and manages SDK telemetry events
 * @module kernel/telemetry/TelemetryCollector
 *
 * Events are stored in a circular buffer (oldest dropped when full).
 * When a StorageAdapter is configured, events are persisted offline
 * so they survive app restarts and can be delivered when connectivity
 * or an endpoint becomes available.
 *
 * All tracked events are also logged via the structured logger for
 * immediate debugging visibility.
 */

import { logger } from '../../utils/logger';
import type { SDKEvent, ITelemetryCollector } from '../../types';
import type { IStorageAdapter } from '../../types/storage.types';

/** Maximum number of events held in the buffer before oldest are dropped */
const MAX_BUFFER_SIZE = 1000;
const BATCH_SIZE = 500;
const REQUEST_TIMEOUT_MS = 5000;

// The opt-in host diagnostics endpoint accepts only operational measurements.
// Keep request URLs, tokens, user IDs, error text and component stacks local.
function diagnostic(event: SDKEvent): SDKEvent | undefined {
  const { type, timestamp, data } = event;
  const base = { type, timestamp, userId: '', tenantId: '' };
  if (type === 'api_request' && typeof data.status === 'number' && typeof data.latencyMs === 'number') {
    return { ...base, data: { status: data.status, latencyMs: data.latencyMs } };
  }
  if (type === 'performance_metric' && data.label === 'kernel_boot' && typeof data.duration === 'number') {
    return { ...base, data: { label: 'kernel_boot', duration: data.duration } };
  }
  if (type === 'error' && typeof data.phase === 'string' &&
      ['boot', 'policy', 'catalog', 'render'].includes(data.phase)) {
    return { ...base, data: { phase: data.phase } };
  }
  return undefined;
}

/** Key used to persist events in the storage adapter */
const PERSISTED_EVENTS_KEY = '__telemetry_persisted_events';

/** Maximum number of events to persist offline */
const MAX_PERSISTED_SIZE = 5000;

export class TelemetryCollector implements ITelemetryCollector {
  private readonly log = logger.child({ component: 'TelemetryCollector' });
  private events: SDKEvent[] = [];
  private enabled = true;
  private flushing?: Promise<void>;
  private storageLoaded = false;
  private diagnosticsOnly = false;
  private endpoint: { url: string; authToken: string } | null = null;
  private storage: IStorageAdapter | null = null;

  /**
   * Configure a storage adapter for offline event persistence.
   * When set, events that cannot be flushed remotely are persisted
   * to storage and restored on next flush attempt.
   */
  setStorage(storage: IStorageAdapter): void {
    if (this.storage !== storage) this.storageLoaded = false;
    this.storage = storage;
    this.log.info('Telemetry storage adapter configured');
  }

  /**
   * Configure a remote telemetry endpoint for flushing events.
   * When set, `flush()` will POST events to this URL with the given auth token.
   */
  setEndpoint(url: string, authToken: string, diagnosticsOnly = false): void {
    this.diagnosticsOnly = diagnosticsOnly;
    this.endpoint = { url, authToken };
    this.log.info('Telemetry endpoint configured');
  }

  /**
   * Track an SDK event by adding it to the in-memory buffer.
   * If the buffer exceeds MAX_BUFFER_SIZE, the oldest event is dropped.
   * Tracking is a no-op when the collector is disabled.
   */
  track(event: SDKEvent): void {
    if (!this.enabled) {
      return;
    }

    this.log.debug('Telemetry event tracked', {
      eventType: event.type,
      moduleId: event.moduleId,
      tenantId: event.tenantId,
    });

    const safeEvent = this.diagnosticsOnly ? diagnostic(event) : event;
    if (!safeEvent) return;
    this.events.push(safeEvent);

    // Drop oldest events when buffer is full
    if (this.events.length > MAX_BUFFER_SIZE) {
      const dropped = this.events.length - MAX_BUFFER_SIZE;
      this.events = this.events.slice(dropped);
      this.log.warn('Telemetry buffer overflow, dropped oldest events', { dropped });
    }
  }

  /**
   * Flush all buffered events.
   *
   * Behavior by configuration:
   * - Endpoint + storage: restore persisted events, send all to endpoint, persist failures
   * - Endpoint only: send buffered events to endpoint, preserve on failure
   * - Storage only: persist buffered events to storage for later delivery
   * - Neither: clear buffer (legacy Phase 1 behavior)
   */
  flush(): Promise<void> {
    if (!this.flushing) {
      this.flushing = this.deliver().finally(() => { this.flushing = undefined; });
    }
    return this.flushing;
  }

  private async deliver(): Promise<void> {
    if (!this.storageLoaded && this.storage) {
      this.events = [...this.restorePersistedEvents(), ...this.events].slice(-MAX_PERSISTED_SIZE);
      this.storageLoaded = true;
    }
    if (!this.events.length) return;
    const endpoint = this.endpoint;
    if (!endpoint) {
      if (this.storage && !this.persistEvents(this.events)) return;
      this.storageLoaded = false;
      this.events = [];
      return;
    }

    // Isolate the snapshot. Events added during fetch belong to the next flush.
    const pending = this.events;
    this.events = [];
    const limited = this.diagnosticsOnly;
    try {
      while (pending.length) {
        const batch = pending.slice(0, BATCH_SIZE);
        const events = limited
          ? batch.map(diagnostic).filter((e): e is SDKEvent => !!e).map(({ type, timestamp, data }) => ({ type, timestamp, data }))
          : batch;
        if (events.length && !await this.send(endpoint, events, limited)) break;
        pending.splice(0, batch.length);
        // Checkpoint accepted batches if the remaining queue was restored from disk.
        if (this.storage && pending.length) this.persistEvents(pending);
      }
    } catch {
      this.log.warn('Telemetry delivery interrupted');
    } finally {
      this.events = [...pending, ...this.events].slice(-MAX_PERSISTED_SIZE);
      if (this.storage) {
        if (this.events.length) this.persistEvents(this.events);
        else this.clearPersistedEvents();
      }
    }
  }

  private async send(endpoint: { url: string; authToken: string }, events: unknown[], limited: boolean) {
    const body = JSON.stringify({ events });
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(endpoint.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + endpoint.authToken },
          body, signal: controller.signal, redirect: 'error',
        });
        if (response.ok) {
          // The platform returns an explicit accepted count. Legacy custom endpoints
          // may acknowledge a batch with a plain 200 or 204.
          if (limited || response.status === 202) return (await response.json())?.accepted === events.length;
          return true;
        }
        if (response.status < 500) return false;
      } finally {
        clearTimeout(timeout);
      }
    }
    return false;
  }

  /**
   * Enable or disable telemetry collection.
   * When disabled, `track()` becomes a no-op but existing buffered
   * events are preserved (call `flush()` to clear them).
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.log.info('Telemetry collection ' + (enabled ? 'enabled' : 'disabled'));
  }

  /**
   * Get a snapshot of all currently buffered events.
   * Returns a shallow copy of the internal array.
   */
  getEvents(): SDKEvent[] {
    return [...this.events];
  }

  /**
   * Get the current number of buffered events.
   */
  getBufferSize(): number {
    return this.events.length;
  }

  /**
   * Check whether telemetry collection is currently enabled.
   */
  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Get the count of persisted (offline) events waiting for delivery.
   */
  getPersistedCount(): number {
    return this.restorePersistedEvents().length;
  }

  // ---------------------------------------------------------------------------
  // Private: offline persistence helpers
  // ---------------------------------------------------------------------------

  /** Persist events to offline storage */
  private persistEvents(events: SDKEvent[]): boolean {
    if (!this.storage) return false;

    try {
      // Trim to max persisted size
      const toStore = events.length > MAX_PERSISTED_SIZE
        ? events.slice(events.length - MAX_PERSISTED_SIZE)
        : events;
      this.storage.setString(PERSISTED_EVENTS_KEY, JSON.stringify(toStore));
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.log.warn('Failed to persist telemetry events', { error: message });
      return false;
    }
  }

  /** Restore persisted events from offline storage */
  private restorePersistedEvents(): SDKEvent[] {
    if (!this.storage) return [];

    try {
      const raw = this.storage.getString(PERSISTED_EVENTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /** Clear persisted events from storage */
  private clearPersistedEvents(): void {
    if (!this.storage) return;

    try {
      this.storage.delete(PERSISTED_EVENTS_KEY);
    } catch {
      // Ignore cleanup failures
    }
  }
}
