import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { LocationPicker } from '../../../src/schema/components/LocationPicker';
import type { RenderContext, SchemaNode } from '../../../src/types';
import { submissionErrors } from '../../../src/schema/field-model';

jest.mock('../../../src/adapters', () => ({
  SDKView: 'View',
  SDKTouchableOpacity: 'Button',
  SDKText: 'Text',
  SDKTextInput: 'Input',
}));

const node: SchemaNode = {
  type: 'location_picker',
  id: 'branch',
  bind: '$state.destination',
  places: [
    { id: 'garden', name: 'Garden', address: '12 West', latitude: 1, longitude: 2 },
    { id: 'river', name: 'River', address: '14 East', latitude: 2, longitude: 3 },
  ],
  allowCoordinates: true,
  useCurrentLocation: true,
  onChange: { action: 'go_back' },
  onError: { action: 'go_back' },
};
function mount(options: Partial<RenderContext> = {}) {
  const context = {
    tenantId: 'test',
    moduleId: 'shop',
    screenId: 'delivery',
    state: {},
    designTokens: { colors: {} },
    onAction: jest.fn(),
    onStateChange: jest.fn(),
    ...options,
  } as unknown as RenderContext;
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<LocationPicker node={node} context={context} />);
  });
  const control = (label: string) => tree.root.findByProps({ accessibilityLabel: label }).props;
  const press = (label: string) =>
    act(async () => {
      await control(label).onPress();
    });
  return { tree, context, control, press };
}
it('supports address search and selection with no providers', async () => {
  const { context, control, press } = mount();
  expect(() => control('Open map')).toThrow();
  expect(() => control('Use current location')).toThrow();
  act(() => control('Search branches or addresses').onChangeText('14 EAST'));
  expect(() => control('Garden, 12 West')).toThrow();
  await press('River, 14 East');
  expect(context.onStateChange).toHaveBeenCalledWith('destination', 'river');
});
it('keeps branches usable after denial and a bad map response', async () => {
  const { context, press } = mount({
    mapProvider: async () => 'foreign',
    requestForegroundLocation: async () => {
      throw { code: 'denied' };
    },
  });
  await press('Use current location');
  expect(context.onAction).toHaveBeenCalledWith(expect.objectContaining({ payload: { value: 'denied' } }));
  await press('Open map');
  expect(context.onStateChange).not.toHaveBeenCalled();
  await press('Garden, 12 West');
  expect(context.onStateChange).toHaveBeenCalledWith('destination', 'garden');
});
it('requires confirmation and strips device metadata', async () => {
  const locate = jest.fn(async () => ({ latitude: 0, longitude: -180, accuracy: 45 }));
  const { context, press } = mount({ requestForegroundLocation: locate });
  expect(locate).not.toHaveBeenCalled();
  await press('Use current location');
  expect(context.onStateChange).not.toHaveBeenCalled();
  await press('Confirm location');
  expect(context.onStateChange).toHaveBeenCalledWith('destination', { latitude: 0, longitude: -180 });
});
it.each(['leave', 'choose'])('aborts pending location and drops late responses on %s', async (mode) => {
  let finish!: (p: { latitude: number; longitude: number }) => void;
  let signal!: AbortSignal;
  const { context, control, tree } = mount({
    requestForegroundLocation: (input) => {
      signal = input.signal;
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  });
  act(() => {
    void control('Use current location').onPress();
  });
  act(() => {
    if (mode === 'leave') tree.unmount();
    else control('Garden, 12 West').onPress();
  });
  expect(signal.aborted).toBe(true);
  await act(async () => finish({ latitude: 1, longitude: 2 }));
  expect(context.onStateChange).toHaveBeenCalledTimes(mode === 'leave' ? 0 : 1);
  if (mode === 'choose') expect(() => control('Confirm location')).toThrow();
});
it('rejects stale IDs, extra metadata and out-of-bounds submissions', () => {
  const check = (destination: unknown) =>
    submissionErrors(node, { place: '$state.destination' }, { destination });
  expect(check('river')).toEqual({});
  expect(check({ latitude: 90, longitude: 0 })).toEqual({});
  for (const value of [
    'foreign',
    { latitude: 91, longitude: 0 },
    { latitude: 0, longitude: 0, accuracy: 12 },
  ])
    expect(check(value).branch).toBeDefined();
});
