export {};

const mockPostMessage = jest.fn();
const mockRandomUUID = jest.fn();
let coordination: typeof import('../sessionChanges');
const originalChannel = Object.getOwnPropertyDescriptor(globalThis, 'BroadcastChannel');
const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
let nextId = 0;

beforeAll(async () => {
  class FakeChannel {
    onmessage = null;
    postMessage = mockPostMessage;
  }
  Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: FakeChannel });
  coordination = await import('../sessionChanges');
});

beforeEach(() => {
  mockRandomUUID.mockReturnValue(`transport-test-${++nextId}`);
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { randomUUID: mockRandomUUID },
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  mockPostMessage.mockReset();
  mockRandomUUID.mockReset();
  if (originalCrypto) Object.defineProperty(globalThis, 'crypto', originalCrypto);
  if (originalLocks) Object.defineProperty(navigator, 'locks', originalLocks);
  else delete (navigator as { locks?: LockManager }).locks;
});

afterAll(() => {
  if (originalChannel) Object.defineProperty(globalThis, 'BroadcastChannel', originalChannel);
  else delete (globalThis as { BroadcastChannel?: typeof BroadcastChannel }).BroadcastChannel;
});

it('allows a transition when only BroadcastChannel can publish', async () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  const finish = await coordination.beginSessionChange();

  expect(mockRandomUUID).toHaveBeenCalledTimes(1);
  expect(mockPostMessage).toHaveBeenCalledWith(expect.objectContaining({ phase: 'start' }));
  finish();
  expect(coordination.sessionChangePending()).toBe(false);
});

it('allows a transition when only storage can publish', async () => {
  mockPostMessage.mockImplementation(() => {
    throw new Error('channel closed');
  });
  const write = jest.spyOn(Storage.prototype, 'setItem');
  const finish = await coordination.beginSessionChange();

  expect(mockRandomUUID).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith(
    'resume-session-change',
    expect.stringContaining('"phase":"start"')
  );
  finish();
  expect(coordination.sessionChangePending()).toBe(false);
});

it('rejects before authentication and releases an acquired lock when both transports fail', async () => {
  let markReleased!: () => void;
  const released = new Promise<void>((resolve) => {
    markReleased = resolve;
  });
  const request = jest.fn((_name: string, callback: (lock: object) => Promise<void>) =>
    Promise.resolve(callback({})).finally(markReleased)
  );

  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } });
  mockPostMessage.mockImplementation(() => {
    throw new Error('channel closed');
  });
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  const auth = jest.fn();
  const performAuth = async () => {
    const finish = await coordination.beginSessionChange();

    try {
      await auth();
    } finally {
      finish();
    }
  };

  await expect(performAuth()).rejects.toBeInstanceOf(coordination.SessionCoordinationError);
  await released;
  expect(mockRandomUUID).toHaveBeenCalledTimes(1);
  expect(auth).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
  expect(coordination.emergencySessionPending()).toBe(true);
});
