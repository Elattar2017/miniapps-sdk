import { checkoutSession, supportsCheckout, type CheckoutProvider } from '../../src/schema/checkout';

const scope = { tenantId: 'a', userId: 'b', moduleId: 'c', screenId: 'd' };
function fixture() {
  let saved: string | undefined;
  const storage = {
    getString: () => saved,
    setString: jest.fn((_: string, value: string) => {
      saved = value;
    }),
    delete: () => {
      saved = undefined;
    },
  };
  const provider = {
    prepare: jest.fn(async () => 'txn_test'),
    present: jest.fn(async () => {}),
    reconcile: jest.fn(),
  };
  const update = jest.fn();
  const finish = jest.fn();
  const session = checkoutSession(provider, scope, storage, update);
  session.resume();
  return { session, storage, provider, update, finish };
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

it('never trusts a provider return and reconciles an uncertain transaction on every retry', async () => {
  const { provider, session, update, finish } = fixture();
  provider.reconcile
    .mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce({ status: 'success' })
    .mockResolvedValueOnce('success');
  session.start(finish);
  await flush();
  expect(update).toHaveBeenLastCalledWith('pending');
  session.start(finish);
  await flush();
  expect(finish).not.toHaveBeenCalled();
  session.refresh();
  await flush();
  expect(provider.present).toHaveBeenCalledTimes(1);
  expect(finish.mock.calls).toEqual([['success']]);
});

it.each(['failed', 'cancelled'])(
  'allows another explicit attempt only after service confirms %s',
  async (status) => {
    const { provider, session, finish } = fixture();
    provider.present.mockRejectedValueOnce(Error('dismissed'));
    provider.reconcile.mockResolvedValueOnce(status).mockResolvedValueOnce('success');
    session.start(finish);
    await flush();
    expect(finish.mock.calls).toEqual([[status]]);
    provider.prepare.mockResolvedValueOnce('txn_next');
    session.start(finish);
    await flush();
    expect(provider.present).toHaveBeenCalledTimes(2);
    expect(finish.mock.calls).toEqual([[status], ['success']]);
  }
);

it('does not present with partial provider support, invalid references or unavailable storage', async () => {
  const { provider, session, storage, finish } = fixture();
  expect(supportsCheckout({ present: provider.present } as unknown as CheckoutProvider)).toBe(false);
  provider.prepare.mockResolvedValueOnce('https://example.invalid');
  session.start(finish);
  await flush();
  expect(storage.setString).not.toHaveBeenCalled();
  storage.setString.mockImplementationOnce(() => {
    throw Error('storage unavailable');
  });
  session.start(finish);
  await flush();
  expect(provider.present).not.toHaveBeenCalled();
  expect(finish).not.toHaveBeenCalled();
});

it('suppresses a late result after session disposal', async () => {
  const { provider, session, finish } = fixture();
  let resolve!: (value: string) => void;
  provider.reconcile.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  session.start(finish);
  await flush();
  session.dispose();
  resolve('success');
  await flush();
  expect(finish).not.toHaveBeenCalled();
});

it('keeps settled success until the host retires this order', async () => {
  const { provider, session, storage, finish, update } = fixture();
  provider.reconcile
    .mockResolvedValueOnce('success')
    .mockResolvedValueOnce('failed')
    .mockResolvedValueOnce('retired');
  session.start(finish);
  await flush();
  session.refresh();
  await flush();
  expect(update).toHaveBeenLastCalledWith('success');
  session.start(finish);
  await flush();
  expect(provider.present).toHaveBeenCalledTimes(1);
  expect(storage.getString()).toBeUndefined();
  expect(update).toHaveBeenLastCalledWith('idle');
  expect(finish).toHaveBeenCalledTimes(1);
});
