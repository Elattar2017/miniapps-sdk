import {
  messageSession,
  supportsMessaging,
  type MessageBatch,
  type ThreadMessage,
} from '../../src/schema/messages';

const scope = { tenantId: 'a', moduleId: 'b', userId: 'c', screenId: 'd', threadId: 'support' };
const row = (sequence: number, deliveryId?: string): ThreadMessage => ({
  id: 'msg_' + sequence,
  sequence,
  mine: !!deliveryId,
  text: 'message ' + sequence,
  status: 'delivered',
  ...(deliveryId ? { deliveryId } : {}),
});
const batch = (messages: ThreadMessage[], revision = 1, unread = 0): MessageBatch => ({
  messages,
  revision,
  unread,
});
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
function fixture() {
  const remove = jest.fn();
  const service = {
    newDeliveryId: jest.fn(() => 'delivery_a'),
    history: jest.fn().mockResolvedValue(batch([])),
    subscribe: jest.fn((_request, _receive, _disconnect) => remove),
    send: jest.fn(),
    markRead: jest.fn(),
  };
  const update = jest.fn();
  const session = messageSession(service, scope, update);
  const latest = () => update.mock.calls[update.mock.calls.length - 1][0];
  session.connect();
  return { session, service, remove, latest, update };
}

it('orders overlapping history and live events without downgrading read receipts or unread revisions', async () => {
  const { service, session, latest } = fixture();
  const receive = service.subscribe.mock.calls[0][1];
  receive(batch([row(3), row(1), row(3), { ...row(2, 'sent'), status: 'read' }], 4, 2));
  await flush();
  receive(batch([row(2, 'sent'), row(1)], 3, 9));
  expect(latest().messages.map((m: ThreadMessage) => m.id)).toEqual(['msg_1', 'msg_2', 'msg_3']);
  expect(latest().messages[1].status).toBe('read');
  expect(latest().unread).toBe(2);
  service.markRead.mockResolvedValue(batch([], 5, 0));
  await session.markRead();
  expect(service.markRead).toHaveBeenCalledWith({ ...scope, signal: expect.anything(), through: 3 });
  expect(latest().unread).toBe(0);
  session.stop();
});

it('reconnects and retries only the failed delivery with its original attachment and id', async () => {
  const { service, session, latest, remove } = fixture();
  await flush();
  service.send.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(row(3, 'delivery_a'));
  session.send('first', 'att_demo');
  await flush();
  service.subscribe.mock.calls[0][2]();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(latest().connection).toBe('offline');
  session.connect();
  await flush();
  session.retry('delivery_a');
  session.retry('delivery_a');
  await flush();
  expect(service.send).toHaveBeenCalledTimes(2);
  for (const [request] of service.send.mock.calls)
    expect(request).toMatchObject({ deliveryId: 'delivery_a', text: 'first', attachmentId: 'att_demo' });
  const receive = service.subscribe.mock.calls[1][1];
  receive(batch([row(3, 'delivery_a'), row(4, 'delivery_a')]));
  expect(latest().drafts).toEqual([]);
  expect(latest().messages).toHaveLength(1);
  session.stop();
});

it('reconciles a lost acknowledgement before retry and ignores late callbacks after sign out', async () => {
  const { service, session, latest, update, remove } = fixture();
  await flush();
  const old = service.subscribe.mock.calls[0];
  let resolve!: (message: ThreadMessage) => void;
  service.send.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  session.send('first');
  old[2]();
  service.history.mockResolvedValue(batch([row(7, 'delivery_a')]));
  session.connect();
  await flush();
  session.retry('delivery_a');
  expect(service.send).toHaveBeenCalledTimes(1);
  expect(latest().drafts).toHaveLength(0);
  expect(old[0].signal.aborted).toBe(true);
  session.stop();
  expect(remove).toHaveBeenCalledTimes(2);
  update.mockClear();
  old[1](batch([row(8)]));
  service.subscribe.mock.calls[1][1](batch([row(9)]));
  resolve(row(10, 'delivery_a'));
  await flush();
  expect(update).not.toHaveBeenCalled();
});

it('rejects invalid sends, mismatched acknowledgements and incomplete hosts', async () => {
  const { service, session, latest } = fixture();
  await flush();
  expect(supportsMessaging({ ...service, subscribe: undefined } as any)).toBe(false);
  expect(session.send('   ')).toBe(false);
  expect(session.send('', 'file:///private')).toBe(false);
  service.send.mockResolvedValue(row(9, 'another'));
  session.send('first');
  await flush();
  expect(latest().drafts[0].status).toBe('failed');
  expect(latest().messages).toHaveLength(0);
  session.stop();
});
