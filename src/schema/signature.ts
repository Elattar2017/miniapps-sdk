import { useEffect, useRef, useState, type ComponentType } from 'react';
import type { AttachmentRequest, PickedAttachment } from './attachment';
import { attachmentId, fieldModel, signatureReceipt, type SignatureReceipt } from './field-model';

export type SignatureRequest = AttachmentRequest & {
  userId: string;
  consentId: string;
  consentText: string;
  method: SignatureReceipt['method'];
};
export type PrepareSignature = (request: SignatureRequest) => Promise<PickedAttachment | null>;
export type SignaturePadProps = { locked: boolean; onDrawing: (prepare: PrepareSignature) => void };
export type SignatureAdapter = { Pad: ComponentType<SignaturePadProps>; alternative: PrepareSignature };
type Field = { id?: string; bind?: string; consentId?: string; consentText?: string };
type Context = {
  tenantId: string;
  moduleId: string;
  screenId: string;
  userId: string;
  state: Record<string, unknown>;
  onStateChange: (key: string, value: unknown) => void;
};
type Phase = 'idle' | 'drawing' | 'review' | 'uploading' | 'failed';
function release(file?: PickedAttachment | null) {
  try {
    file?.release?.();
  } catch {
    /* Do not expose host data through error events. */
  }
}
export function useSignature(
  node: Field,
  ctx: Context,
  alternative: PrepareSignature | undefined,
  disabled: boolean,
  emit: (event: 'onChange' | 'onError' | 'onDismiss', value: unknown) => void
) {
  const key = fieldModel(node).key;
  const done = !!key && signatureReceipt(ctx.state[key], node.consentId);
  const available = !!(
    key &&
    node.id &&
    typeof node.consentId === 'string' &&
    /^[A-Za-z0-9_-]{1,80}$/.test(node.consentId) &&
    typeof node.consentText === 'string' &&
    node.consentText.trim() &&
    node.consentText.length <= 1500 &&
    !node.consentText.includes('$') &&
    alternative
  );
  const [phase, setPhase] = useState<Phase>('idle');
  const [method, setMethod] = useState<SignatureReceipt['method']>('drawn');
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const prepare = useRef<PrepareSignature | undefined>(undefined);
  const active = useRef<AbortController | undefined>(undefined);
  const file = useRef<PickedAttachment | undefined>(undefined);
  const { tenantId, moduleId, screenId, userId } = ctx;
  function dispose() {
    const task = active.current;
    active.current = undefined;
    task?.abort();
    const old = file.current;
    file.current = undefined;
    prepare.current = undefined;
    release(old);
  }
  function reset() {
    dispose();
    setPhase('idle');
    setReady(false);
    setError('');
    setProgress(0);
  }
  useEffect(() => {
    reset();
    return dispose;
  }, [
    tenantId,
    moduleId,
    screenId,
    userId,
    node.id,
    node.consentId,
    node.consentText,
    key,
    alternative,
    disabled,
  ]);
  function begin(mode: SignatureReceipt['method']) {
    if (disabled || !available || done || !key || active.current) return;
    reset();
    setMethod(mode);
    if (mode === 'alternative') {
      prepare.current = alternative;
      setPhase('review');
    } else setPhase('drawing');
  }
  function onDrawing(callback: PrepareSignature) {
    if (phase !== 'drawing' || disabled) return;
    prepare.current = callback;
    setReady(true);
  }
  function clear(cancel = false) {
    reset();
    if (done && key) {
      ctx.onStateChange(key, '');
      emit('onChange', '');
    }
    emit('onDismiss', cancel ? 'cancelled' : 'cleared');
  }
  async function confirm() {
    const { id, consentId, consentText } = node;
    if (
      disabled ||
      done ||
      active.current ||
      !prepare.current ||
      !key ||
      !id ||
      !consentId ||
      !consentText ||
      (phase !== 'review' && phase !== 'failed')
    )
      return;
    const task = new AbortController();
    active.current = task;
    const { signal } = task;
    setPhase('uploading');
    setError('');
    setProgress(0);
    const maxSize = 2 * 1024 * 1024;
    const accept = method === 'drawn' ? ['image/png'] : ['image/png', 'application/pdf'];
    const request = {
      tenantId,
      moduleId,
      screenId,
      userId,
      fieldId: id,
      consentId,
      consentText,
      method,
      accept,
      maxSize,
      signal,
    };
    const fail = (code: string) => {
      if (active.current !== task) return;
      active.current = undefined;
      setPhase('failed');
      setError(code === 'denied' ? 'Signature access denied' : 'Signature not saved. Retry or clear.');
      emit('onError', code);
    };
    let result: string;
    try {
      if (!file.current) {
        const selected = await prepare.current(request);
        if (signal.aborted) return release(selected);
        if (!selected) {
          clear(true);
          return;
        }
        if (
          !Number.isSafeInteger(selected.size) ||
          selected.size <= 0 ||
          selected.size > maxSize ||
          !accept.includes(selected.type)
        ) {
          release(selected);
          return fail('invalid_attachment');
        }
        file.current = selected;
      }
      result = await file.current.upload({
        signal,
        onProgress: (n) => {
          if (active.current === task && Number.isFinite(n))
            setProgress(Math.min(99, Math.max(0, Math.floor(n * 100))));
        },
      });
    } catch (e) {
      return fail((e as { code?: string })?.code === 'denied' ? 'denied' : 'upload_failed');
    }
    if (active.current !== task) return;
    if (!attachmentId(result)) return fail('invalid_id');
    active.current = undefined;
    const receipt: SignatureReceipt = { attachmentId: result, consentId, method };
    reset();
    ctx.onStateChange(key, receipt);
    emit('onChange', receipt);
  }
  return {
    available,
    done,
    ready,
    phase,
    method,
    progress,
    error,
    begin,
    onDrawing,
    confirm,
    clear,
    reset,
    review: () => {
      if (ready && phase === 'drawing') setPhase('review');
    },
  };
}
