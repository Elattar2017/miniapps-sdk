import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useCollection } from './collection';
import { attachmentId } from './field-model';
import { useAttachment, type AttachmentHandler } from './attachment';

export type MessageScope = {
  tenantId: string;
  userId: string;
  moduleId: string;
  screenId: string;
  threadId: string;
};
export type MessageRequest = MessageScope & { signal: AbortSignal };
export type OutgoingMessage = { deliveryId: string; text: string; attachmentId?: string };
export type ThreadMessage = {
  id: string;
  sequence: number;
  mine: boolean;
  text: string;
  attachmentId?: string;
  deliveryId?: string;
  status: 'sent' | 'delivered' | 'read';
};
export type MessageBatch = { messages: ThreadMessage[]; unread: number; revision: number; older?: string };
export interface MessagingService {
  newDeliveryId(scope: MessageScope): string;
  history(request: MessageRequest & { before?: string }): Promise<MessageBatch>;
  subscribe(
    request: MessageRequest,
    receive: (batch: MessageBatch) => void,
    disconnect: () => void
  ): () => void;
  send(request: MessageRequest & OutgoingMessage): Promise<ThreadMessage>;
  markRead(request: MessageRequest & { through: number }): Promise<MessageBatch>;
}
export function supportsMessaging(service?: MessagingService): service is MessagingService {
  return (
    !!service &&
    [service.history, service.subscribe, service.send, service.newDeliveryId, service.markRead].every(
      (fn) => typeof fn === 'function'
    )
  );
}
type Draft = OutgoingMessage & { status: 'sending' | 'failed' };
type Snapshot = {
  messages: ThreadMessage[];
  drafts: Draft[];
  unread: number;
  connection: 'loading' | 'online' | 'offline';
  older: boolean;
  busy: boolean;
  error: boolean;
};
const initial: Snapshot = {
  messages: [],
  drafts: [],
  unread: 0,
  connection: 'loading',
  older: false,
  busy: false,
  error: false,
};
const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
const rank = { sent: 1, delivered: 2, read: 3 };
function valid(m: ThreadMessage) {
  return (
    m &&
    validId(m.id) &&
    Number.isSafeInteger(m.sequence) &&
    m.sequence >= 0 &&
    typeof m.mine === 'boolean' &&
    typeof m.text === 'string' &&
    m.text.length <= 2000 &&
    (m.text.trim() || attachmentId(m.attachmentId)) &&
    (!m.mine || validId(m.deliveryId)) &&
    (m.attachmentId === undefined || attachmentId(m.attachmentId)) &&
    ['sent', 'delivered', 'read'].includes(m.status)
  );
}
export function messageSession(
  service: MessagingService,
  scope: MessageScope,
  update: (snapshot: Snapshot) => void
) {
  const rows = new Map<string, ThreadMessage>();
  const drafts = new Map<string, Draft>();
  const delivered = new Map<string, string>();
  let revision = -1,
    unread = 0,
    older: string | undefined;
  let connection: Snapshot['connection'] = 'loading',
    busy = false,
    error = false;
  let active: AbortController | undefined, unsubscribe: (() => void) | undefined;
  function publish() {
    update({
      messages: [...rows.values()].sort((a, b) => a.sequence - b.sequence || a.id.localeCompare(b.id)),
      drafts: [...drafts.values()],
      unread,
      connection,
      older: !!older,
      busy,
      error,
    });
  }
  function merge(m: ThreadMessage) {
    if (!valid(m)) return false;
    const previous = rows.get(m.id);
    if (
      previous &&
      (previous.mine !== m.mine || previous.deliveryId !== m.deliveryId || previous.sequence !== m.sequence)
    )
      return false;
    if (m.mine && m.deliveryId) {
      const known = delivered.get(m.deliveryId);
      if (known && known !== m.id) return false;
      delivered.set(m.deliveryId, m.id);
      drafts.delete(m.deliveryId);
    }
    if (!previous || rank[m.status] > rank[previous.status]) rows.set(m.id, { ...m });
    return true;
  }
  function accept(batch: MessageBatch) {
    if (
      !batch ||
      !Array.isArray(batch.messages) ||
      !Number.isSafeInteger(batch.revision) ||
      batch.revision < 0 ||
      !Number.isSafeInteger(batch.unread) ||
      batch.unread < 0 ||
      !batch.messages.every(valid)
    )
      return false;
    for (const m of batch.messages) merge(m);
    if (batch.revision > revision) {
      revision = batch.revision;
      unread = batch.unread;
    }
    return true;
  }
  function stop() {
    const old = active,
      remove = unsubscribe;
    active = undefined;
    unsubscribe = undefined;
    old?.abort();
    try {
      remove?.();
    } catch {
      /* No transport details in UI. */
    }
    for (const [id, item] of drafts) drafts.set(id, { ...item, status: 'failed' });
    busy = false;
    connection = 'offline';
  }
  function disconnect() {
    stop();
    publish();
  }
  async function load(kind: 'connect' | 'older' | 'read') {
    const task = active;
    if (!task || busy || (kind === 'older' && !older)) return;
    busy = true;
    error = false;
    publish();
    const request = { ...scope, signal: task.signal };
    try {
      const batch =
        kind === 'read'
          ? await service.markRead({
              ...request,
              through: [...rows.values()].reduce((n, m) => Math.max(n, m.sequence), 0),
            })
          : await service.history({ ...request, before: kind === 'older' ? older : undefined });
      if (active !== task) return;
      if (!accept(batch)) throw Error();
      if (kind !== 'read') older = typeof batch.older === 'string' ? batch.older : undefined;
      connection = 'online';
    } catch {
      if (active !== task) return;
      if (kind === 'connect') {
        disconnect();
        return;
      }
      error = true;
    }
    busy = false;
    publish();
  }
  function connect() {
    stop();
    const task = new AbortController();
    active = task;
    connection = 'loading';
    try {
      const remove = service.subscribe(
        { ...scope, signal: task.signal },
        (batch) => {
          if (active !== task) return;
          if (!accept(batch)) error = true;
          publish();
        },
        () => {
          if (active === task) disconnect();
        }
      );
      if (active !== task) {
        remove();
        return;
      }
      unsubscribe = remove;
      void load('connect');
    } catch {
      disconnect();
    }
  }
  async function transmit(message: OutgoingMessage) {
    const task = active;
    if (!task || connection !== 'online') return;
    const { deliveryId, text, attachmentId: file } = message;
    const outgoing = { deliveryId, text, ...(file ? { attachmentId: file } : {}) };
    const sending: Draft = { ...outgoing, status: 'sending' };
    drafts.set(deliveryId, sending);
    publish();
    try {
      const result = await service.send({ ...scope, ...outgoing, signal: task.signal });
      if (active !== task || drafts.get(deliveryId) !== sending) return;
      if (!result?.mine || result.deliveryId !== deliveryId || !merge(result)) throw Error();
    } catch {
      if (active !== task || drafts.get(deliveryId) !== sending) return;
      drafts.set(deliveryId, { ...sending, status: 'failed' });
    }
    publish();
  }
  return {
    connect,
    disconnect,
    stop,
    loadOlder: () => load('older'),
    markRead: () => load('read'),
    send(text: string, file?: string) {
      if (
        connection !== 'online' ||
        text.length > 2000 ||
        (!text.trim() && !file) ||
        (file !== undefined && !attachmentId(file))
      )
        return false;
      let deliveryId: string;
      try {
        deliveryId = service.newDeliveryId(scope);
      } catch {
        deliveryId = '';
      }
      if (!validId(deliveryId) || drafts.has(deliveryId) || delivered.has(deliveryId)) {
        error = true;
        publish();
        return false;
      }
      void transmit({ deliveryId, text: text.trim(), attachmentId: file });
      return true;
    },
    retry(id: string) {
      const item = drafts.get(id);
      if (item?.status === 'failed') void transmit(item);
    },
  };
}
export function useMessages(
  service: MessagingService,
  scope: MessageScope,
  attachmentHandler?: AttachmentHandler
) {
  const [state, setState] = useState(initial);
  const [text, edit] = useState('');
  const consumed = useRef(false);
  const [file, setFile] = useState<string>();
  useLayoutEffect(() => {
    consumed.current = false;
  }, [text, file]);
  const session = useMemo(
    () => messageSession(service, scope, setState),
    [service, scope.tenantId, scope.userId, scope.moduleId, scope.screenId, scope.threadId]
  );
  useLayoutEffect(() => {
    session.connect();
    return session.stop;
  }, [session]);
  const upload = useAttachment(
    { id: 'attachment' },
    {
      ...scope,
      attachmentHandler,
      state: { attachment: file },
      onStateChange: (_, value) => setFile(attachmentId(value) ? value : undefined),
    },
    false,
    () => {}
  );
  const collection = useCollection(
    state.messages.map((m) => ({ id: m.id, title: m.text.trim() || 'Attachment', detail: m.status })),
    {}
  );
  const canSend = state.connection === 'online' && !upload.busy && !upload.retry && !!(text.trim() || file);
  return {
    ...state,
    ...session,
    upload,
    canSend,
    text,
    edit,
    rows: collection.visible,
    submit() {
      if (canSend && !consumed.current && session.send(text, file)) {
        consumed.current = true;
        edit('');
        setFile(undefined);
      }
    },
  };
}
