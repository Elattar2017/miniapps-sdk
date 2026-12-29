import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { PaymentResult } from '../../../src/schema/components/PaymentResult';
import type { RenderContext, SchemaNode } from '../../../src/types';

jest.mock('../../../src/adapters', () => ({
  SDKView: 'View',
  SDKText: 'Text',
  SDKTouchableOpacity: 'Button',
}));

it('announces the reconciled outcome and offers status refresh without starting checkout', () => {
  let tree!: ReactTestRenderer;
  const refreshPayment = jest.fn();
  const node = { type: 'payment_result', status: 'success' } as unknown as SchemaNode;
  const render = (paymentStatus: string, locale = 'en') => (
    <PaymentResult
      node={node}
      context={
        {
          designTokens: { colors: {} },
          paymentStatus,
          refreshPayment,
          locale,
        } as unknown as RenderContext
      }
    />
  );
  act(() => {
    tree = create(render('pending'));
  });
  const message = () => tree.root.findByProps({ accessibilityLiveRegion: 'polite' }).props.children;
  expect(message()).toContain('Payment pending');
  act(() => tree.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
  expect(refreshPayment).toHaveBeenCalledTimes(1);
  act(() => tree.update(render('checking')));
  expect(tree.root.findAllByProps({ accessibilityRole: 'button' })).toHaveLength(0);
  act(() => tree.update(render('success', 'ar')));
  expect(message()).toBe('تم الدفع بنجاح');
  act(() => tree.unmount());
});
