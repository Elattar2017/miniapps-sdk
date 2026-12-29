import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Messages } from '../../../src/schema/components/Messages';
import type { RenderContext } from '../../../src/types';

jest.mock('react-native');

it('keeps the composer local, blocks a second tap and tears down the old account on sign out', async () => {
  const remove = jest.fn();
  const messaging = {
    newDeliveryId: jest.fn(() => 'delivery'),
    history: jest.fn(async () => ({ messages: [], revision: 1, unread: 0 })),
    subscribe: jest.fn((_scope, _event) => remove),
    send: jest.fn(async () => {
      throw Error('private');
    }),
    markRead: jest.fn(),
  };
  const onStateChange = jest.fn(),
    onAction = jest.fn();
  const render = (id: string) => (
    <Messages
      node={{ type: 'messages', threadId: 'support' }}
      context={
        {
          messaging,
          tenantId: 'a',
          moduleId: 'b',
          screenId: 'c',
          user: { id },
          state: {},
          data: {},
          designTokens: { colors: { primary: '#222222' }, borderRadius: { default: 8 } },
          onStateChange,
          onAction,
        } as unknown as RenderContext
      }
    />
  );
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(render('user'));
  });
  const input = () => tree.root.findAllByProps({ placeholder: 'Write a message' })[0].props;
  expect(input().multiline).toBe(true);
  act(() => input().onChangeText('First line\nSecond line'));
  const send = tree.root.findByProps({ accessibilityLabel: 'Send message' }).props.onPress;
  await act(async () => {
    send();
    send();
  });
  expect(messaging.send).toHaveBeenCalledTimes(1);
  expect(messaging.send).toHaveBeenCalledWith(
    expect.objectContaining({ text: 'First line\nSecond line', threadId: 'support' })
  );
  act(() => input().onChangeText('Next draft'));
  expect(onStateChange).not.toHaveBeenCalled();
  expect(onAction).not.toHaveBeenCalled();
  await act(async () => tree.update(render('other')));
  expect(remove).toHaveBeenCalledTimes(1);
  expect(messaging.subscribe.mock.calls[0][0].signal.aborted).toBe(true);
  expect(input().value).toBe('');
  expect(JSON.stringify(tree.toJSON())).not.toContain('First line');
  act(() => tree.unmount());
  expect(remove).toHaveBeenCalledTimes(2);
});
