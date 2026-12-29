import React from 'react';
import { SDKView, SDKText, SDKTouchableOpacity } from '../../adapters';
import type { SchemaComponentProps } from '../../types';

export function PaymentResult({ node, context }: SchemaComponentProps) {
  const status = context.paymentStatus ?? 'unavailable';
  const ar = context.locale?.startsWith('ar');
  const { primary, text, border } = context.designTokens.colors;
  const message = {
    idle: ['Ready for checkout', 'جاهز للدفع'],
    checking: ['Checking payment…', 'جارٍ التحقق من الدفع…'],
    pending: [
      'Payment pending. Check status before trying again.',
      'الدفع قيد الانتظار. تحقق من الحالة قبل المحاولة مرة أخرى.',
    ],
    success: ['Payment successful', 'تم الدفع بنجاح'],
    failed: ['Payment failed. You can try again.', 'فشل الدفع. يمكنك المحاولة مرة أخرى.'],
    cancelled: ['Payment cancelled', 'تم إلغاء الدفع'],
    unavailable: ['Checkout unavailable', 'الدفع غير متاح'],
  }[status][ar ? 1 : 0];
  return (
    <SDKView
      style={{
        gap: 8,
        padding: 16,
        borderWidth: 1,
        borderRadius: 14,
        borderColor: border ?? '#CBD5E1',
        ...node.style,
      }}
    >
      <SDKText style={{ color: text, fontWeight: '600' }}>
        {node.label || (ar ? 'حالة الدفع' : 'Payment status')}
      </SDKText>
      <SDKText accessibilityLiveRegion="polite" style={{ color: text, fontSize: 17, lineHeight: 24 }}>
        {message}
      </SDKText>
      {context.refreshPayment && status !== 'idle' && status !== 'checking' && (
        <SDKTouchableOpacity
          accessibilityRole="button"
          onPress={context.refreshPayment}
          style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}
        >
          <SDKText style={{ color: primary, fontWeight: '600' }}>
            {ar ? 'تحقق من الحالة' : 'Check status'}
          </SDKText>
        </SDKTouchableOpacity>
      )}
    </SDKView>
  );
}
