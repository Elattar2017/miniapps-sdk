import React from 'react';
import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SignatureCapture } from '../../../src/schema/components/SignatureCapture';
import { submissionErrors, safeDraft } from '../../../src/schema/field-model';
import type { PickedAttachment } from '../../../src/schema/attachment';
import type { RenderContext, SchemaNode } from '../../../src/types';

jest.mock('react-native');
jest.mock('../../../src/adapters', () => ({
  SDKView: 'View',
  SDKText: 'Text',
  SDKTouchableOpacity: 'Button',
}));
function Pad() {
  return null;
}
const node = {
  type: 'signature_capture',
  id: 'signature',
  consentId: 'delivery_v1',
  consentText: 'Received.',
  onChange: { action: 'show_toast' },
} as SchemaNode;
async function fixture(upload: PickedAttachment['upload']) {
  jest.spyOn(AppState,'addEventListener').mockReturnValue({ remove: jest.fn() });
  const release = jest.fn();
  const prepare = jest.fn(async () => ({ type: 'image/png', size: 100, release, upload }));
  const context = {
    tenantId: 'tenant',
    moduleId: 'delivery',
    screenId: 'sign',
    user: { id: 'user' },
    state: {},
    onAction: jest.fn(),
    onStateChange: jest.fn(),
    designTokens: { colors: {} },
    signatureCapture: { Pad, alternative: prepare },
  } as unknown as RenderContext;
  let tree!: ReactTestRenderer;
  const render = () => <SignatureCapture context={context} node={node} />;
  await act(async () => {
    tree = create(render());
  });
  const control = (name: string) => tree.root.findByProps({ accessibilityLabel: name }).props;
  const press = (name: string) =>
    act(async () => {
      await control(name).onPress();
    });
  return { tree, control, press, prepare, context, release, render };
}

it.each(['cancel', 'logout', 'unmount'])('aborts transfer and drops late success on %s', async (reason) => {
  let finish!: (id: string) => void;
  let signal!: AbortSignal;
  const f = await fixture((req) => {
    signal = req.signal;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  await f.press('Use accessible alternative');
  await act(async () => {
    void f.control('Agree and submit').onPress();
  });
  if (reason === 'cancel') await f.press('Cancel');
  else if (reason === 'unmount') act(() => f.tree.unmount());
  else
    act(() => {
      f.context.user = { ...f.context.user, id: '' };
      f.tree.update(f.render());
    });
  expect(signal.aborted).toBe(true);
  await act(async () => finish('att_late'));
  expect(f.release).toHaveBeenCalledTimes(1);
  expect(f.context.onStateChange).not.toHaveBeenCalled();
  expect(f.context.onAction).not.toHaveBeenCalled();
});

it('requires a mark, explicit confirmation and successful retry before a form can complete', async () => {
  const upload = jest.fn().mockRejectedValueOnce(Error('private')).mockResolvedValueOnce('att_sent');
  const f = await fixture(upload);
  await f.press('Draw signature');
  expect(f.control('Review signature').disabled).toBe(true);
  act(() => f.tree.root.findByType(Pad).props.onDrawing(f.prepare));
  await f.press('Review signature');
  expect(f.prepare).not.toHaveBeenCalled();
  await f.press('Agree and submit');
  expect(f.context.onStateChange).not.toHaveBeenCalled();
  const errors = (signature: unknown) =>
    submissionErrors(node, { receipt: '$state.signature' }, { signature });
  expect(errors(undefined).signature).toBeDefined();
  await f.press('Retry');
  expect(f.prepare).toHaveBeenCalledTimes(1);
  expect(f.release).toHaveBeenCalledTimes(1);
  const receipt = { attachmentId: 'att_sent', consentId: 'delivery_v1', method: 'drawn' };
  expect(f.context.onStateChange).toHaveBeenCalledWith('signature', receipt);
  expect(errors(receipt)).toEqual({});
  expect(errors({ ...receipt, consentId: 'old' }).signature).toBeDefined();
  expect(safeDraft({ ...node, strokes: [1], value: receipt })).toEqual(node);
});
