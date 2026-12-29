import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { SDKView, SDKText, SDKTouchableOpacity } from '../../adapters';
import { useFormControl } from '../form-scope';
import { useSignature } from '../signature';
import { emitChange } from './field-change';
import type { SchemaComponentProps } from '../../types';

export function SignatureCapture(props: SchemaComponentProps) {
  const { context, node } = props;
  return (
    <Capture
      key={JSON.stringify([
        context.tenantId,
        context.user.id,
        context.moduleId,
        context.screenId,
        node.id,
        node.bind,
        node.consentId,
        node.consentText,
      ])}
      {...props}
    />
  );
}
function Capture({ node, context }: SchemaComponentProps) {
  const ref = useFormControl(node.id);
  const disabled = !!node.disabled && node.disabled !== 'false';
  const Pad = context.signatureCapture?.Pad;
  const s = useSignature(
    node,
    { ...context, userId: String(context.user.id) },
    Pad ? context.signatureCapture?.alternative : undefined,
    disabled,
    (event, value) => emitChange(context, node[event], value)
  );
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') s.reset();
    });
    return () => listener.remove();
  }, []);
  const { primary, text, border } = context.designTokens.colors;
  const button = (label: string, press: () => void, first = false, locked = false) => (
    <SDKTouchableOpacity
      accessibilityRole="button"
      ref={first ? ref : undefined}
      accessibilityLabel={label}
      disabled={disabled || locked}
      accessibilityState={{ disabled: disabled || locked }}
      onPress={press}
      style={{
        minHeight: 48,
        borderWidth: 1,
        borderColor: first ? primary : border ?? '#CBD5E1',
        borderRadius: 12,
        paddingHorizontal: 14,
        justifyContent: 'center',
        alignItems: 'center',
        opacity: disabled || locked ? 0.5 : 1,
      }}
    >
      <SDKText style={{ fontWeight: '600', color: primary }}>{label}</SDKText>
    </SDKTouchableOpacity>
  );
  const error = s.error || (!s.done && context.validationErrors?.[node.id ?? '']?.join(' '));
  const busy = s.phase === 'uploading';
  return (
    <SDKView style={{ ...node.style, gap: 8 }}>
      <SDKText style={{ color: text, fontSize: 17, fontWeight: '600' }}>{node.label || 'Signature'}</SDKText>
      <SDKText style={{ color: text, lineHeight: 22 }}>{node.consentText}</SDKText>
      {s.done ? (
        <>
          <SDKText accessibilityLiveRegion="polite">Signature saved</SDKText>
          {button('Clear signature', () => s.clear(), true)}
        </>
      ) : !s.available ? (
        button('Signature capture unavailable', () => {}, true, true)
      ) : s.phase === 'idle' ? (
        <>
          {button('Draw signature', () => s.begin('drawn'), true)}
          {button('Use accessible alternative', () => s.begin('alternative'))}
        </>
      ) : (
        <>
          {s.method === 'drawn' && Pad ? (
            <Pad locked={s.phase !== 'drawing'} onDrawing={s.onDrawing} />
          ) : (
            <SDKText style={{ color: text }}>
              Continue with the approved alternative after reviewing the statement.
            </SDKText>
          )}
          {busy ? (
            <SDKText accessibilityLiveRegion="polite">Uploading {s.progress}%</SDKText>
          ) : s.phase === 'drawing' ? (
            button('Review signature', s.review, true, !s.ready)
          ) : (
            button(s.phase === 'failed' ? 'Retry' : 'Agree and submit', s.confirm, true)
          )}
          {!busy && s.method === 'drawn' && button('Clear signature', () => s.clear())}
          {button('Cancel', () => s.clear(true), busy)}
        </>
      )}
      {!!error && <SDKText accessibilityRole="alert">{error}</SDKText>}
    </SDKView>
  );
}
