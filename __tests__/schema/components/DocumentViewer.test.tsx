import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { DocumentViewer } from '../../../src/schema/components/DocumentViewer';
import {
  documentReference,
  type DocumentResolver,
  type OpenDocument,
  type PdfProps,
} from '../../../src/schema/document-viewer';
import { hostedCapabilities } from '../../../src/schema/screen-contract';
import type { RenderContext, SchemaNode } from '../../../src/types';

jest.mock('react-native');
jest.mock('../../../src/schema/components/ActionPanel', () => ({ focusControl: jest.fn() }));
jest.mock('../../../src/adapters', () => ({
  SDKText: 'Text',
  SDKView: 'View',
  SDKTouchableOpacity: 'Button',
  SDKScrollView: 'Scroll',
  SDKModal: 'Modal',
  getSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));

function fixture(options: Partial<SchemaNode> = {}, custom?: DocumentResolver, ttl = 1000) {
  const release = jest.fn(),
    share = jest.fn(),
    download = jest.fn();
  const resource: OpenDocument = {
    contentType: 'application/pdf',
    localUri: 'file:///tmp/private.pdf',
    text: 'Accessible statement',
    release,
    share,
    download,
  };
  const resolve = jest.fn(custom ?? (async () => resource));
  const Pdf = (_props: PdfProps) => null;
  const context = {
    tenantId: 't',
    moduleId: 'm',
    screenId: 's',
    user: { id: 'a' },
    designTokens: { colors: {} },
    onAction: jest.fn(),
    data: { document: { reference: 'doc_1', contentType: 'application/pdf', expiresAt: Date.now() + ttl } },
    documentViewer: { resolve, Pdf },
  } as unknown as RenderContext;
  const node: SchemaNode = {
    type: 'document_viewer',
    dataSource: 'document',
    label: 'Statement',
    onDismiss: { action: 'go_back' },
    onError: { action: 'go_back' },
    ...options,
  };
  let tree!: ReactTestRenderer;
  const render = () => <DocumentViewer node={node} context={context} />;
  act(() => {
    tree = create(render());
  });
  const control = (label: string) => tree.root.findByProps({ accessibilityLabel: label }).props;
  const press = (label: string) =>
    act(async () => {
      await control(label).onPress();
    });
  return {
    tree,
    resolve,
    resource,
    release,
    share,
    download,
    context,
    press,
    control,
    logout: () => {
      context.user = { id: 'other' };
      act(() => tree.update(render()));
    },
    visible: () => tree.root.findAllByType('Modal' as any).length > 0,
  };
}

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

it('rejects expired or malformed references without host access', async () => {
  const f = fixture({}, undefined, -1);
  await f.press('Open document');
  expect(f.resolve).not.toHaveBeenCalled();
  expect(f.context.onAction).toHaveBeenCalledWith(expect.objectContaining({ payload: { value: 'expired' } }));
  expect(f.visible()).toBe(false);
  const record = { reference: 'doc', contentType: 'text/plain', expiresAt: Date.now() + 300 };
  expect(documentReference(record, 'Stale offline')).toBeUndefined();
  expect(documentReference({ ...record, reference: 'file:///tmp/private' })).toBeUndefined();
  expect(documentReference({ ...record, contentType: 'text/html' })).toBeUndefined();
  expect(hostedCapabilities(true, true)).not.toContain('documentViewer.v1');
  expect(hostedCapabilities(false, false, undefined, true)).toContain('documentViewer.v1');
});

it('opens the accessible alternative, denies implicit exports and expires in place', async () => {
  const f = fixture();
  await f.press('Open document');
  expect(f.visible()).toBe(true);
  expect(() => f.control('Share')).toThrow();
  expect(() => f.control('Download')).toThrow();
  await f.press('Read text');
  expect(JSON.stringify(f.tree.toJSON())).toContain('Accessible statement');
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  expect(f.visible()).toBe(false);
  expect(f.release).toHaveBeenCalledTimes(1);
  expect(f.share).not.toHaveBeenCalled();
  expect(f.download).not.toHaveBeenCalled();
  expect(f.context.onAction).toHaveBeenCalledWith(expect.objectContaining({ payload: { value: 'expired' } }));
});

it('requires both approvals and closes an open document on logout', async () => {
  const f = fixture({ allowShare: true, allowDownload: true });
  delete f.resource.download;
  await f.press('Open document');
  expect(() => f.control('Download')).toThrow();
  await f.press('Share');
  expect(f.share).toHaveBeenCalledTimes(1);
  f.logout();
  expect(f.visible()).toBe(false);
  expect(f.release).toHaveBeenCalledTimes(1);
  expect(f.context.onAction).not.toHaveBeenCalled();
  act(() => f.tree.unmount());
  expect(f.release).toHaveBeenCalledTimes(1);
});

it('releases late results after cancellation without presenting or sharing them', async () => {
  let finish!: (result: OpenDocument) => void;
  const f = fixture(
    {},
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  act(() => {
    void f.control('Open document').onPress();
  });
  await f.press('Cancel');
  expect(f.resolve.mock.calls[0][0].signal.aborted).toBe(true);
  await act(async () => finish(f.resource));
  expect(f.visible()).toBe(false);
  expect(f.release).toHaveBeenCalledTimes(1);
  expect(f.context.onAction).toHaveBeenCalledTimes(1);
  expect(f.context.onAction).toHaveBeenCalledWith(expect.objectContaining({ payload: { value: 'closed' } }));
});

it('rejects an unauthorized location, releases it and can retry safely', async () => {
  const f = fixture();
  f.resource.localUri = 'https://example.org/private.pdf';
  await f.press('Open document');
  expect(f.release).toHaveBeenCalledTimes(1);
  expect(f.visible()).toBe(false);
  f.resource.localUri = 'file:///tmp/private.pdf';
  await f.press('Open document');
  await f.press('Close');
  expect(f.release).toHaveBeenCalledTimes(2);
  expect(JSON.stringify((f.context.onAction as jest.Mock).mock.calls)).not.toContain('private.pdf');
});
