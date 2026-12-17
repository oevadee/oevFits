import { createSessions } from './sessions';

it('releases a session only when no call uses it any more', async () => {
  const release = jest.fn();
  const sessions = createSessions(release);
  let finish!: () => void;
  const call = sessions.use('s1', () => new Promise<void>((resolve) => (finish = resolve)));
  const other = sessions.use('s1', async () => {});
  sessions.release('s1');
  await other;
  expect(release).not.toHaveBeenCalled();
  finish();
  await call;
  expect(release.mock.calls).toEqual([['s1']]);
  sessions.release('s2');
  expect(release).toHaveBeenCalledTimes(2);
});

it('survives a call and a release that fail', async () => {
  const release = jest.fn(async () => Promise.reject(new Error('gone')));
  const sessions = createSessions(release);
  await expect(sessions.use('s1', async () => Promise.reject(new Error('no')))).rejects.toThrow('no');
  sessions.release('s1');
  expect(release).toHaveBeenCalledTimes(1);
});
