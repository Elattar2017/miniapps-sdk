import React, { useEffect, useState, useRef } from 'react';
import { AppState } from 'react-native';
import {
  SDKView,
  SDKText,
  SDKTouchableOpacity,
  SDKModal,
  SDKScrollView,
  getSafeAreaInsets,
} from '../../adapters';
import type { SchemaComponentProps } from '../../types';
import { documentReference, useDocumentViewer, type DocumentReference } from '../document-viewer';
import { emitChange } from './field-change';
import { focusControl } from './ActionPanel';

export function DocumentViewer(props: SchemaComponentProps) {
  const { node, context } = props;
  const source = node.dataSource ?? '';
  const reference = documentReference(context.data[source], context.sourceStatus?.[source]);
  const key = JSON.stringify([
    context.tenantId,
    context.user.id,
    context.moduleId,
    context.screenId,
    source,
    reference,
  ]);
  return <Reader key={key} {...props} reference={reference} />;
}

function Reader({ node, context, reference }: SchemaComponentProps & { reference?: DocumentReference }) {
  const { tenantId, moduleId, screenId, documentViewer } = context;
  const title = node.label || 'Document';
  const Pdf = documentViewer?.Pdf;
  const opener = useRef<React.ElementRef<typeof SDKTouchableOpacity>>(null);
  const heading = useRef<React.ElementRef<typeof SDKText>>(null);
  const [plain, setPlain] = useState(false);
  const viewer = useDocumentViewer(
    reference,
    documentViewer?.resolve,
    { tenantId, moduleId, screenId, userId: String(context.user.id) },
    node,
    (event, code) => emitChange(context, node[event], code)
  );
  const { doc } = viewer;
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') viewer.close(undefined, true);
    });
    return () => listener.remove();
  }, []);
  const { text, primary, surface, border } = context.designTokens.colors;
  const button = (label: string, press: () => void, disabled = false, trigger = false) => (
    <SDKTouchableOpacity
      ref={trigger ? opener : undefined}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={press}
      style={{
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: 48,
        borderWidth: 1,
        borderRadius: 12,
        borderColor: border ?? '#CBD5E1',
        paddingHorizontal: 14,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <SDKText style={{ color: primary, fontWeight: '600' }}>{label}</SDKText>
    </SDKTouchableOpacity>
  );
  const inset = getSafeAreaInsets();
  const message = !documentViewer ? 'Document viewer unavailable' : viewer.error;
  return (
    <SDKView style={{ ...node.style, gap: 8 }}>
      <SDKText style={{ fontSize: 17, fontWeight: '600', color: text }}>{title}</SDKText>
      {!!message && !doc && (
        <SDKText accessibilityRole="alert" style={{ color: text }}>
          {message}
        </SDKText>
      )}
      {viewer.busy
        ? button('Cancel', () => viewer.close())
        : button(
            'Open document',
            () => {
              setPlain(false);
              void viewer.open();
            },
            !documentViewer,
            true
          )}
      {!!message &&
        context.reloadSource &&
        node.dataSource &&
        button('Refresh document', () => context.reloadSource?.(node.dataSource!))}
      {doc && (
        <SDKModal
          visible
          animationType="none"
          onShow={() => focusControl(heading.current)}
          onRequestClose={() => viewer.close()}
          onDismiss={() => focusControl(opener.current)}
        >
          <SDKView
            accessibilityViewIsModal
            style={{
              flex: 1,
              padding: 16,
              paddingTop: inset.top + 16,
              paddingBottom: inset.bottom + 16,
              backgroundColor: surface ?? '#fff',
              gap: 10,
            }}
          >
            <SDKView style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <SDKText
                ref={heading}
                accessibilityRole="header"
                style={{ flex: 1, color: text, fontSize: 18, fontWeight: '600' }}
              >
                {title}
              </SDKText>
              {button('Close', () => viewer.close())}
            </SDKView>
            {doc.contentType === 'application/pdf' && Pdf && !plain ? (
              <Pdf uri={doc.localUri!} failed={viewer.failed} />
            ) : (
              <SDKScrollView style={{ flex: 1 }}>
                <SDKText style={{ color: text, fontSize: 17, lineHeight: 26 }}>{doc.text}</SDKText>
              </SDKScrollView>
            )}
            {!!viewer.error && <SDKText accessibilityRole="alert">{viewer.error}</SDKText>}
            <SDKView style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {doc.contentType === 'application/pdf' &&
                Pdf &&
                button(plain ? 'View PDF' : 'Read text', () => setPlain(!plain))}
              {viewer.permitted('share') && button('Share', () => viewer.perform('share'), viewer.action)}
              {viewer.permitted('download') &&
                button('Download', () => viewer.perform('download'), viewer.action)}
            </SDKView>
          </SDKView>
        </SDKModal>
      )}
    </SDKView>
  );
}
