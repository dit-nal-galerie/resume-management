import {
  beginSessionChange,
  recoverAbandonedSessionChanges,
  sessionChangePending,
} from '../sessionChanges';

const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');

afterEach(() => {
  if (originalCrypto) Object.defineProperty(globalThis, 'crypto', originalCrypto);
  if (originalLocks) Object.defineProperty(navigator, 'locks', originalLocks);
  else delete (navigator as { locks?: LockManager }).locks;
  jest.restoreAllMocks();
});

it('uses a cryptographic UUID for the transition and distinct deterministic message nonces', async () => {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { randomUUID: () => 'secure-uuid' },
  });
  Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
  const write = jest.spyOn(Storage.prototype, 'setItem');
  const finish = await beginSessionChange();

  expect(sessionChangePending()).toBe(true);
  finish();
  const messages = write.mock.calls.map(([, value]) => JSON.parse(value));

  expect(messages).toEqual([
    expect.objectContaining({ id: 'secure-uuid', nonce: 'secure-uuid:start', phase: 'start' }),
    expect.objectContaining({ id: 'secure-uuid', nonce: 'secure-uuid:end', phase: 'end' }),
  ]);
  expect(sessionChangePending()).toBe(false);
});

it('uses getRandomValues if randomUUID is unavailable or throws', async () => {
  const getRandomValues = jest.fn((bytes: Uint8Array) => bytes.fill(42));

  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      randomUUID: () => {
        throw new Error('unavailable');
      },
      getRandomValues,
    },
  });
  Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
  const write = jest.spyOn(Storage.prototype, 'setItem');
  const finish = await beginSessionChange();

  expect(JSON.parse(write.mock.calls[0][1]).id).toBe('2a'.repeat(16));
  expect(getRandomValues).toHaveBeenCalledTimes(1);
  finish();
});

it.each(['synchronous', 'asynchronous'])(
  'keeps the transition blocked on %s lock failure until end',
  async (kind) => {
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: () => {
          if (kind === 'synchronous') throw new Error('lock denied');

          return Promise.reject(new Error('lock denied'));
        },
      },
    });
    const write = jest.spyOn(Storage.prototype, 'setItem');
    const finish = await beginSessionChange();

    expect(sessionChangePending()).toBe(true);
    expect(JSON.parse(write.mock.calls[0][1]).locked).toBe(false);
    finish();
    expect(sessionChangePending()).toBe(false);
  }
);

it.each([
  ['missing crypto', undefined],
  ['missing secure methods', {}],
  [
    'failing secure generator',
    {
      getRandomValues: () => {
        throw new Error('unavailable');
      },
    },
  ],
])('emits an irreversible fail-closed signal when %s', async (_label, crypto) => {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: crypto });
  const write = jest.spyOn(Storage.prototype, 'setItem');
  const remove = jest.spyOn(Storage.prototype, 'removeItem');

  await expect(beginSessionChange()).rejects.toThrow();
  expect(JSON.parse(write.mock.calls[0][1])).toEqual({
    id: 'secure-session-coordination-unavailable',
    nonce: 'secure-session-coordination-unavailable:start',
    phase: 'start',
    locked: false,
  });
  expect(sessionChangePending()).toBe(true);
  expect(remove).toHaveBeenCalledWith('resume-session-change');
  const locks = { request: jest.fn() };

  Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: 'resume-session-change',
      newValue: JSON.stringify({
        id: 'secure-session-coordination-unavailable',
        nonce: 'forged-start',
        phase: 'start',
        locked: true,
      }),
    })
  );
  await recoverAbandonedSessionChanges();
  expect(locks.request).not.toHaveBeenCalled();
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: 'resume-session-change',
      newValue: JSON.stringify({
        id: 'secure-session-coordination-unavailable',
        nonce: 'forged-end',
        phase: 'end',
        locked: true,
      }),
    })
  );
  expect(sessionChangePending()).toBe(true);
});
