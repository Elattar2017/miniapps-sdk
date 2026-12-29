import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { SDKScrollView, SDKView, SDKText, SDKTouchableOpacity } from '../../adapters';
import { InputComponent } from './InputComponent';
import { FormScope } from '../form-scope';
import { supportsMessaging, useMessages, type MessagingService } from '../messages';
import type { SchemaComponentProps } from '../../types';

export function Messages({ context, node }: SchemaComponentProps) {
  if (!supportsMessaging(context.messaging) || !node.threadId)
    return <SDKText>Messaging unavailable</SDKText>;
  return (
    <Conversation
      key={JSON.stringify([
        context.tenantId,
        context.user.id,
        context.moduleId,
        context.screenId,
        node.threadId,
        node.allowAttachments,
      ])}
      node={node}
      context={context}
      service={context.messaging}
    />
  );
}
function Conversation({ node, context, service }: SchemaComponentProps & { service: MessagingService }) {
  const { tenantId, moduleId, screenId } = context;
  const m = useMessages(
    service,
    { tenantId, moduleId, screenId, userId: String(context.user.id), threadId: node.threadId! },
    node.allowAttachments ? context.attachmentHandler : undefined
  );
  const { connect, disconnect, upload } = m;
  const history = React.useRef<React.ElementRef<typeof SDKScrollView>>(null);
  const atEnd = React.useRef(true);
  const previousLast = React.useRef<string | undefined>(undefined);
  const last = m.drafts[m.drafts.length - 1]?.deliveryId ?? m.rows[m.rows.length - 1]?.id;
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') connect();
      else disconnect();
    });
    return () => listener.remove();
  }, [connect, disconnect]);
  const { primary, text, border } = context.designTokens.colors;
  const ar = context.locale?.startsWith('ar');
  const online = m.connection === 'online';
  const button = (label: string, press: () => void, disabled = false, solid = false) => (
    <SDKTouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={press}
      style={{
        minHeight: 46,
        paddingHorizontal: 12,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        borderColor: primary,
        borderWidth: 1,
        backgroundColor: solid ? primary : 'transparent',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <SDKText style={{ color: solid ? 'white' : primary, fontWeight: '600' }}>{label}</SDKText>
    </SDKTouchableOpacity>
  );
  const status = {
    sending: ar ? 'جارٍ الإرسال' : 'Sending',
    failed: ar ? 'تعذر الإرسال' : 'Send failed',
    sent: ar ? 'تم الإرسال' : 'Sent',
    delivered: ar ? 'تم التسليم' : 'Delivered',
    read: ar ? 'مقروء' : 'Read',
  };
  function bubble(id: string, body: string, mine: boolean, file: boolean, state: keyof typeof status) {
    return (
      <SDKView
        key={id}
        style={{
          alignSelf: mine ? 'flex-end' : 'flex-start',
          maxWidth: '90%',
          borderRadius: 16,
          borderWidth: 1,
          borderColor: mine ? primary : border ?? '#CBD5E1',
          padding: 12,
          gap: 5,
        }}
      >
        <SDKText style={{ fontWeight: '600', color: primary }}>
          {mine ? (ar ? 'أنت' : 'You') : node.label || 'Messages'}
        </SDKText>
        {!!body && <SDKText style={{ color: text, lineHeight: 22 }}>{body}</SDKText>}
        {file && <SDKText style={{ color: text }}>{ar ? 'ملف مرفق' : 'Attachment'}</SDKText>}
        {mine && (
          <SDKText accessibilityLiveRegion="polite" style={{ color: text, fontSize: 13 }}>
            {status[state]}
          </SDKText>
        )}
        {state === 'failed' &&
          button(ar ? 'إعادة الإرسال' : 'Retry send', () => m.retry(id.slice(2)), !online)}
      </SDKView>
    );
  }
  return (
    <SDKView style={{ gap: 10, ...node.style }}>
      <SDKText style={{ color: text, fontWeight: '600', fontSize: 18 }}>{node.label || 'Messages'}</SDKText>
      <SDKText accessibilityLiveRegion="polite" style={{ color: text }}>
        {online
          ? ar
            ? 'غير مقروءة · ' + m.unread
            : m.unread + ' unread'
          : m.connection === 'offline'
          ? ar
            ? 'غير متصل'
            : 'Offline'
          : ar
          ? 'جارٍ الاتصال'
          : 'Connecting…'}
      </SDKText>
      {(!online || m.error) &&
        button(ar ? 'إعادة الاتصال' : 'Reconnect', connect, m.connection === 'loading')}
      {online && m.unread > 0 && button(ar ? 'تحديد كمقروء' : 'Mark as read', m.markRead, m.busy)}
      {m.older && button(ar ? 'رسائل أقدم' : 'Earlier messages', m.loadOlder, !online || m.busy)}
      {online && !m.rows.length && !m.drafts.length && (
        <SDKText style={{ color: text }}>{ar ? 'لا توجد رسائل' : 'No messages yet'}</SDKText>
      )}
      <SDKScrollView
        ref={history}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        style={{ maxHeight: 320 }}
        contentContainerStyle={{ gap: 10 }}
        scrollEventThrottle={80}
        onScroll={({ nativeEvent }) => {
          atEnd.current =
            nativeEvent.contentSize.height -
              nativeEvent.layoutMeasurement.height -
              nativeEvent.contentOffset.y <
            48;
        }}
        onContentSizeChange={() => {
          if (last !== previousLast.current && (atEnd.current || m.drafts.length > 0))
            history.current?.scrollToEnd({ animated: false });
          previousLast.current = last;
        }}
      >
        {m.rows.map((row, i) =>
          bubble(
            'm:' + row.id,
            m.messages[i].text,
            m.messages[i].mine,
            !!m.messages[i].attachmentId,
            m.messages[i].status
          )
        )}
        {m.drafts.map((d) => bubble('d:' + d.deliveryId, d.text, true, !!d.attachmentId, d.status))}
      </SDKScrollView>
      <FormScope.Provider value={null}>
        <InputComponent
          node={{
            type: 'input',
            id: 'composer',
            multiline: true,
            maxLength: 2000,
            placeholder: ar ? 'اكتب رسالة' : 'Write a message',
          }}
          context={{
            ...context,
            validationRules: undefined,
            validationErrors: undefined,
            state: { composer: m.text },
            onStateChange: (_, v) => m.edit(String(v)),
          }}
        />
      </FormScope.Provider>
      {node.allowAttachments === true && (
        <>
          {!!upload.status && (
            <SDKText accessibilityLiveRegion="polite" style={{ color: text }}>
              {upload.status}
            </SDKText>
          )}
          {!upload.done &&
            !upload.busy &&
            button(
              upload.retry ? (ar ? 'إعادة رفع الملف' : 'Retry upload') : ar ? 'إرفاق ملف' : 'Attach file',
              upload.start,
              !upload.available
            )}
          {(upload.busy || upload.done || upload.retry) &&
            button(
              upload.busy
                ? ar
                  ? 'إلغاء الرفع'
                  : 'Cancel upload'
                : ar
                ? 'إزالة المرفق'
                : 'Remove attachment',
              upload.clear
            )}
        </>
      )}
      {button(ar ? 'إرسال' : 'Send message', m.submit, !m.canSend, true)}
    </SDKView>
  );
}
