import { verificationSession } from '../../src/schema/verification';

const scope = { tenantId: 'a', userId: 'b', moduleId: 'c', screenId: 'd' };
afterEach(() => jest.useRealTimers());

it('expires a pending challenge once and ignores a delayed success', async () => {
  jest.useFakeTimers();
  const session = verificationSession();
  const finish = jest.fn();
  let complete!: () => void;
  let signal!: AbortSignal;
  session.start(request => {
    signal = request.signal;
    return new Promise(resolve => { complete = () => resolve('verified'); });
  }, scope, 'sign_in', finish);
  jest.advanceTimersByTime(120000);
  expect(signal.aborted).toBe(true);
  complete();
  await Promise.resolve();
  expect(finish).toHaveBeenCalledTimes(1);
  expect(finish).toHaveBeenCalledWith('expired');
});

it('fails closed on unknown methods and missing providers', () => {
  const session = verificationSession();
  const handler = jest.fn();
  const finish = jest.fn();
  session.start(handler, scope, '$state.method', finish);
  session.start(undefined, scope, 'one_time_code', finish);
  expect(handler).not.toHaveBeenCalled();
  expect(finish.mock.calls).toEqual([['failed'], ['failed']]);
});
