import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState } from 'react-native';
import { CodeDisplay } from '../../../src/schema/components/CodeDisplay';
import { encodeCode } from '../../../src/schema/display-code';
import type { RenderContext, SchemaNode } from '../../../src/types';

jest.mock('react-native');
jest.mock('react-native-svg', () => ({ Svg: 'Svg', Path: 'Path', Rect: 'Rect' }), { virtual: true });
jest.mock('../../../src/adapters', () => ({
  SDKView: 'View',
  SDKText: 'Text',
  SDKTouchableOpacity: 'Button',
}));

const node: SchemaNode = {
  type: 'code_display',
  dataSource: 'pass',
  codeFormat: 'qr',
  valueField: 'token',
  expiryField: 'expiresAt',
  fallbackField: 'memberId',
};
function fixture() {
  const reloadSource = jest.fn();
  const camera = jest.fn();
  const context = {
    data: { pass: { token: 'CODE-123', expiresAt: Date.now() + 1000, memberId: 'Member 42' } },
    designTokens: { colors: {} },
    reloadSource,
    onAction: camera,
  } as unknown as RenderContext;
  let tree!: ReactTestRenderer;
  const render = () => <CodeDisplay context={context} node={node} />;
  act(() => {
    tree = create(render());
  });
  const visible = () => tree.root.findAllByType('Path' as any).length;
  const text = () => JSON.stringify(tree.toJSON());
  return {
    tree,
    visible,
    text,
    context,
    reloadSource,
    camera,
    update: () => act(() => tree.update(render())),
  };
}
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('removes the graphic and approved ID at expiry and only refreshes the bound source', () => {
  const f = fixture();
  expect(f.visible()).toBe(1);
  expect(f.text()).toContain('Member 42');
  expect(f.text()).not.toContain('CODE-123');
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  expect(f.visible()).toBe(0);
  expect(f.text()).not.toContain('Member 42');
  expect(f.text()).toContain('Code expired');
  act(() => f.tree.root.findByType('Button' as any).props.onPress());
  expect(f.reloadSource).toHaveBeenCalledWith('pass');
  expect(f.camera).not.toHaveBeenCalled();
  act(() => f.tree.unmount());
});

it('checks the clock on resume even when suspended timers have not fired', () => {
  const remove = jest.fn();
  let change!: (state: 'active' | 'background') => void;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener: any) => {
    change = listener;
    return { remove };
  });
  const f = fixture();
  expect(f.visible()).toBe(1);
  act(() => change('background'));
  expect(f.visible()).toBe(0);
  jest.setSystemTime(Date.now() + 5000);
  act(() => change('active'));
  expect(f.visible()).toBe(0);
  expect(f.text()).toContain('Code expired');
  act(() => f.tree.unmount());
  expect(remove).toHaveBeenCalled();
});

it('hides stale and malformed responses, even during refresh', () => {
  const f = fixture();
  for (const status of ['Refreshing', 'Stale error', 'Stale offline']) {
    f.context.sourceStatus = { pass: status };
    f.update();
    expect(f.visible()).toBe(0);
  }
  f.context.sourceStatus = { pass: '' };
  f.context.data = { pass: { token: 'DEMO', expiresAt: 'invalid', memberId: 'Member 42' } };
  f.update();
  expect(f.visible()).toBe(0);
  f.context.data = { pass: { token: 'NEXT', memberId: 'NEXT', expiresAt: Date.now() + 5000 } };
  f.update();
  expect(f.visible()).toBe(1);
  expect(f.text()).not.toContain('NEXT');
  act(() => f.tree.unmount());
});

it('enforces printable payloads and bounded lengths for each encoder', () => {
  for (const [format, max] of [
    ['qr', 128],
    ['code-128', 16],
  ] as const) {
    expect(encodeCode(format, 'A'.repeat(max))?.path).toBeTruthy();
    for (const value of [null, 123, '', ' ', 'ab\ncd', '中', 'a'.repeat(max + 1)])
      expect(encodeCode(format, value)).toBeUndefined();
  }
});

it.each(['qr', 'code-128'] as const)('independently decodes the %s graphics path', (format) => {
  const {
    QRCodeReader,
    Code128Reader,
    RGBLuminanceSource,
    HybridBinarizer,
    BinaryBitmap,
  } = require('@zxing/library');
  const payload = 'TICKET-00429';
  const { width, height, path } = encodeCode(format, payload)!;
  const scale = 4;
  const pixels = new Uint8ClampedArray(width * height * scale * scale).fill(255);
  for (const run of path.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\d+z/g)) {
    const [x, y, w, h] = run.slice(1).map(Number);
    for (let r = y * scale; r < (y + h) * scale; r++) {
      const offset = (r * width + x) * scale;
      pixels.fill(0, offset, offset + w * scale);
    }
  }
  const source = new RGBLuminanceSource(pixels, width * scale, height * scale);
  const reader = format === 'qr' ? new QRCodeReader() : new Code128Reader();
  expect(reader.decode(new BinaryBitmap(new HybridBinarizer(source))).getText()).toBe(payload);
});
