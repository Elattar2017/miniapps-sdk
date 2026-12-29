import { useEffect, useRef, useState, type ComponentType } from 'react';

export type DocumentReference = {
  reference: string;
  expiresAt: number;
  contentType: 'application/pdf' | 'text/plain';
};
export type DocumentRequest = DocumentReference & {
  tenantId: string;
  moduleId: string;
  screenId: string;
  userId: string;
  signal: AbortSignal;
};
export type OpenDocument = {
  contentType: DocumentReference['contentType'];
  text: string;
  localUri?: string;
  release: () => void | Promise<void>;
  share?: (signal: AbortSignal) => Promise<void>;
  download?: (signal: AbortSignal) => Promise<void>;
};
export type DocumentResolver = (request: DocumentRequest) => Promise<OpenDocument>;
export type PdfProps = { uri: string; failed: () => void };
export type DocumentViewerAdapter = { resolve: DocumentResolver; Pdf: ComponentType<PdfProps> };

export function documentReference(record: unknown, status?: string): DocumentReference | undefined {
  if (status && status !== 'Ready') return;
  const d = record as Partial<DocumentReference> | null;
  if (
    typeof d?.reference === 'string' &&
    /^[A-Za-z0-9_-]{1,128}$/.test(d.reference) &&
    typeof d.expiresAt === 'number' &&
    Number.isSafeInteger(d.expiresAt) &&
    d.expiresAt > 0 &&
    d.expiresAt <= 8640000000000000 &&
    (d.contentType === 'application/pdf' || d.contentType === 'text/plain')
  )
    return { reference: d.reference, expiresAt: d.expiresAt, contentType: d.contentType };
  return undefined;
}

async function release(doc?: OpenDocument) {
  try {
    await doc?.release();
  } catch {
    /* Never forward provider details or file paths to screen actions. */
  }
}

const messages = {
  expired: 'Document expired',
  denied: 'Document access denied',
  unavailable: 'Document unavailable',
  invalid: 'Unsupported document',
  action_failed: 'Document action failed',
};

export function useDocumentViewer(
  ref: DocumentReference | undefined,
  resolve: DocumentResolver | undefined,
  scope: Pick<DocumentRequest, 'tenantId' | 'moduleId' | 'screenId' | 'userId'>,
  options: { allowShare?: boolean; allowDownload?: boolean },
  emit: (event: 'onDismiss' | 'onError', code: string) => void
) {
  const [doc, setDoc] = useState<OpenDocument>();
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<
    | {
        task: AbortController;
        doc?: OpenDocument;
        timer?: ReturnType<typeof setTimeout>;
        exporting?: boolean;
      }
    | undefined
  >(undefined);
  function dispose() {
    const current = active.current;
    if (!current) return;
    active.current = undefined;
    clearTimeout(current.timer);
    current.task.abort();
    void release(current.doc);
  }
  function close(reason?: keyof typeof messages, silent = false) {
    if (!active.current && !reason) return;
    dispose();
    setBusy(false);
    setAction(false);
    setDoc(undefined);
    setError(reason ? messages[reason] : '');
    if (!silent) emit(reason ? 'onError' : 'onDismiss', reason ?? 'closed');
  }
  useEffect(() => {
    setDoc(undefined);
    setBusy(false);
    setAction(false);
    setError('');
    return dispose;
  }, [
    resolve,
    ref?.reference,
    ref?.expiresAt,
    ref?.contentType,
    scope.userId,
    scope.tenantId,
    scope.moduleId,
    scope.screenId,
  ]);

  async function open() {
    if (active.current) return;
    if (!ref || !resolve) return close('unavailable');
    if (ref.expiresAt <= Date.now()) return close('expired');
    const task = new AbortController();
    active.current = { task };
    setError('');
    setBusy(true);
    const check = () => {
      if (active.current?.task !== task) return;
      const remaining = ref.expiresAt - Date.now();
      if (remaining <= 0) close('expired');
      else active.current.timer = setTimeout(check, Math.min(remaining, 30000));
    };
    check();
    if (task.signal.aborted) return;
    let result: OpenDocument;
    try {
      result = await resolve({ ...scope, ...ref, signal: task.signal });
    } catch (err) {
      if (!task.signal.aborted)
        close((err as { code?: string })?.code === 'denied' ? 'denied' : 'unavailable');
      return;
    }
    if (task.signal.aborted) {
      void release(result);
      return;
    }
    active.current.doc = result;
    if (ref.expiresAt <= Date.now()) return close('expired');
    if (
      !result ||
      result.contentType !== ref.contentType ||
      typeof result.release !== 'function' ||
      typeof result.text !== 'string' ||
      !result.text.trim() ||
      (result.contentType === 'application/pdf' &&
        (typeof result.localUri !== 'string' || !/^file:\/\/\/[^\0]+$/.test(result.localUri)))
    ) {
      return close('invalid');
    }
    setBusy(false);
    setDoc(result);
  }
  const permitted = (type: 'share' | 'download') =>
    !!doc &&
    typeof doc[type] === 'function' &&
    (type === 'share' ? options.allowShare : options.allowDownload) === true;
  async function perform(type: 'share' | 'download') {
    const session = active.current;
    if (!session || session.exporting || session.doc !== doc || !permitted(type) || !ref) return;
    if (Date.now() >= ref.expiresAt) return close('expired');
    session.exporting = true;
    setAction(true);
    setError('');
    try {
      await doc![type]!(session.task.signal);
    } catch {
      if (active.current === session) {
        setError(messages.action_failed);
        emit('onError', 'action_failed');
      }
    } finally {
      if (active.current === session) {
        session.exporting = false;
        setAction(false);
      }
    }
  }
  return {
    doc,
    busy,
    action,
    error,
    open,
    close,
    perform,
    permitted,
    failed: () => {
      if (doc && active.current?.doc === doc) close('invalid');
    },
  };
}
